import type { Edge, Node, NodeChange } from "@xyflow/react";
import { applyNodeChanges } from "@xyflow/react";
import React from "react";

type XY = { x: number; y: number };

export const TWEEN_MS = 380;

/** Ease in and out: unfolding starts gently and lands gently. */
export const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export const lerp = (a: XY, b: XY, t: number): XY => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/**
 * One frame of the move from what is on screen to a new layout, at eased
 * progress `t`:
 * - a node on screen and in the layout slides from where it is to its place;
 * - a new node grows out of `origin` (the node that was unfolded) and fades in;
 * - a node that is no longer in the layout slides back into `origin` and fades
 *   out (`leaving`; drawn until the end, never clickable).
 * Without an origin, new nodes fade in where they land and leaving ones fade
 * out where they are.
 */
export const tweenFrame = <N extends Node>({
  from,
  target,
  leaving,
  origin,
  t,
}: {
  from: Map<string, XY>;
  target: N[];
  leaving: N[];
  origin: XY | null;
  t: number;
}): N[] => {
  const nodes = target.map((node): N => {
    const start = from.get(node.id);
    // Not moving: the same object, so the node does not render again.
    if (start && start.x === node.position.x && start.y === node.position.y) return node;
    if (start) return { ...node, position: lerp(start, node.position, t) };
    return {
      ...node,
      position: lerp(origin ?? node.position, node.position, t),
      style: { ...node.style, opacity: t },
    };
  });
  const gone = leaving.map(
    (node): N => ({
      ...node,
      position: lerp(node.position, origin ?? node.position, t),
      style: { ...node.style, opacity: 1 - t, pointerEvents: "none" },
      selectable: false,
      zIndex: -1,
    }),
  );
  return [...gone, ...nodes];
};

/**
 * Shows a canvas's layouts by moving between them rather than jumping: each
 * new layout is tweened in from whatever is on screen at that moment (so a
 * second click mid-move just turns the move), new nodes growing out of the
 * unfolded node and folded ones shrinking back into it. Skipped for anyone who
 * asked their system for reduced motion.
 *
 * `onScreen` is kept up to date with where every node is drawn, frame by frame
 * and after a drag: it is what the next layout starts from, and where the
 * exploration reads a clicked node's place.
 */
export const useTween = <N extends Node, E extends Edge>(
  layout: { nodes: N[]; edges: E[]; origin: XY | null } | null,
  onScreen: React.MutableRefObject<Map<string, XY>>,
) => {
  const [shown, setShown] = React.useState<{ nodes: N[]; edges: E[] }>({ nodes: [], edges: [] });
  const shownRef = React.useRef(shown);
  shownRef.current = shown;

  React.useEffect(() => {
    if (!layout) return;
    const from = new Map(onScreen.current);
    const ids = new Set(layout.nodes.map((node) => node.id));
    // What is on screen and not in the new layout, where it is now.
    const leaving = shownRef.current.nodes
      .filter((node) => !ids.has(node.id) && from.has(node.id))
      .map((node) => ({ ...node, position: from.get(node.id)! }));
    const edgeIds = new Set(layout.edges.map((edge) => edge.id));
    const leavingIds = new Set(leaving.map((node) => node.id));
    const leavingEdges = shownRef.current.edges.filter(
      (edge) => !edgeIds.has(edge.id) && (ids.has(edge.source) || leavingIds.has(edge.source)) && (ids.has(edge.target) || leavingIds.has(edge.target)),
    );

    const record = (nodes: N[]) => {
      const next = new Map<string, XY>();
      for (const node of nodes) if (ids.has(node.id)) next.set(node.id, node.position);
      onScreen.current = next;
    };

    const still =
      from.size === 0 ||
      (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
    if (still) {
      record(layout.nodes);
      setShown({ nodes: layout.nodes, edges: layout.edges });
      return;
    }

    let frame = 0;
    const started = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - started) / TWEEN_MS);
      const done = t >= 1;
      const nodes = done
        ? layout.nodes
        : tweenFrame({ from, target: layout.nodes, leaving, origin: layout.origin, t: ease(t) });
      record(nodes);
      setShown({ nodes, edges: done ? layout.edges : [...leavingEdges, ...layout.edges] });
      if (!done) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [layout, onScreen]);

  /** A drag (or a selection) on the canvas: applied to what is shown, and remembered as where the node is. */
  const onNodesChange = React.useCallback(
    (changes: NodeChange<N>[]) => {
      setShown((current) => {
        const nodes = applyNodeChanges(changes, current.nodes);
        for (const change of changes) {
          if (change.type === "position" && change.position && onScreen.current.has(change.id)) {
            onScreen.current.set(change.id, change.position);
          }
        }
        return { ...current, nodes };
      });
    },
    [onScreen],
  );

  return { nodes: shown.nodes, edges: shown.edges, onNodesChange };
};
