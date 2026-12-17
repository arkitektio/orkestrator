import { reportError } from "@/core/notify";
import React from "react";
import {
  directionsOf,
  Direction,
  ExplorableGraph,
  exploreGraph,
  hidesAnything,
  sameGraph,
  sameUnfolded,
  setUnfolded,
  SideControl,
  sideControl,
  Sides,
  Unfolded,
  WalkState,
  Way,
} from "./explore";

type Position = { x: number; y: number };

/**
 * What a plain click starts from: `last` (the node unfolded before) folded
 * back, unless what is clicked hangs off it (folding it would hide them), it
 * is one of them, or it is unfolded from the start (the root).
 */
export const foldsAway = (
  graph: ExplorableGraph,
  unfolded: Unfolded,
  last: string | null,
  clicked: string[],
  initial: Unfolded,
): Unfolded => {
  if (!last || clicked.includes(last) || !unfolded[last] || initial[last]) return unfolded;
  const folded = setUnfolded(unfolded, last, "both", false);
  const { sides } = exploreGraph(graph, folded);
  return clicked.every((key) => key in sides) ? folded : unfolded;
};
/** What `settle` moves: any canvas's React Flow instance, whatever its node types. */
type Viewport = {
  fitView: (options: { padding: number; maxZoom: number }) => unknown;
};

/**
 * Where what is unfolded is kept when the canvas does not keep it itself: the
 * page's URL, so Back undoes an unfold, and coming back to the page (or opening
 * a link to it) shows the picture as it was. `null` is the start.
 */
export type KeptUnfolded = { value: Unfolded | null; onChange: (next: Unfolded | null) => void };

export type Exploration<G extends ExplorableGraph> = {
  /** What is drawn of everything loaded. The same object while nothing drawn changes. */
  picture: G;
  sides: Sides;
  unfolded: Unfolded;
  /** The nodes being loaded right now, and which way. */
  expanding: Record<string, Way>;
  /** Unfold a node one way or both: what is loaded is drawn at once, the rest is asked for. */
  unfold: (key: string, way: Way) => Promise<void>;
  fold: (key: string, way: Way) => void;
  /** A node's side button: fold that side where it is unfolded and shows something, else unfold it. */
  toggleSide: (key: string, direction: Direction) => void;
  /**
   * A click on a node (or on several drawn as one): unfold them both ways
   * while anything around them is still hidden or unloaded, else fold them.
   * `alone` (a plain click, not ⌘/Ctrl): unfolding also folds the node
   * unfolded last, unless what is clicked hangs off it (`foldsAway`).
   */
  toggleNode: (keys: string | string[], options?: { alone?: boolean }) => void;
  /** Back to the root and its direct neighbours, or to `to`. */
  foldAll: (to?: Unfolded) => void;
  /** Whether anything beyond the start is unfolded. */
  canFoldAll: boolean;
  /** What a node's side offers, for its "+" / "−". */
  controlOf: (key: string, direction: Direction) => SideControl;
  /**
   * A new layout, moved so the node someone clicked lands exactly where it is
   * on screen (the graph grows around where they are looking; the viewport
   * never jumps), and that node's place as the `origin` new nodes grow out of.
   */
  placed: (positions: Map<string, Position>) => { positions: Map<string, Position>; origin: Position | null };
  /** The layout failed: the next one frames everything rather than holding a node still. */
  dropAnchor: () => void;
  /** Hold `key` still on screen through the next layout. */
  anchorAt: (key: string) => void;
  /**
   * Called once a layout is on the canvas: frames everything the first time,
   * and again as a kept picture is loaded back in, until someone clicks.
   */
  settle: (instance: Viewport) => void;
};

/**
 * Everything an explorable canvas does around its graph, whatever the graph
 * is: which nodes are unfolded, loading what is not loaded yet (once per node
 * at a time), folding, and keeping the node someone clicked still on screen
 * while the canvas lays itself out again around it.
 *
 * The caller owns the loaded graph (merging an answer in is the graph's own
 * business) and says, per node and direction, what is left to load. `load`
 * asks the server and merges the answer into the caller's graph; a failure is
 * reported here.
 */
export const useExploration = <G extends ExplorableGraph>({
  graph,
  initialUnfolded,
  walkState,
  load,
  errorTitle,
  samePicture = sameGraph,
  onScreen,
  kept,
  framed = false,
}: {
  /** Everything loaded so far. */
  graph: G;
  initialUnfolded: () => Unfolded;
  walkState: (key: string, direction: Direction) => WalkState;
  /** Ask the server for what is around `key`, only the directions given, and merge it in. */
  load: (key: string, way: Way) => Promise<void>;
  /** What a failed load is reported as. */
  errorTitle: string;
  /**
   * Whether two drawn graphs are the same picture. By default the same root,
   * nodes and edges; a graph that draws more than those (the lineage graph's
   * "not everything is shown") says so here.
   */
  samePicture?: (a: G, b: G) => boolean;
  /** Where each node is drawn right now (`useTween` keeps it): where a clicked node is. */
  onScreen: React.MutableRefObject<Map<string, Position>>;
  /** Keep what is unfolded here rather than in the canvas. Its `value` must be one object while it says the same. */
  kept?: KeptUnfolded;
  /** The viewport is already where it should be (the canvas came back as it was left): never frame. */
  framed?: boolean;
}): Exploration<G> => {
  const [initial] = React.useState(initialUnfolded);
  const [local, setLocal] = React.useState<Unfolded>(initial);
  const unfolded = kept ? (kept.value ?? initial) : local;
  const [expanding, setExpanding] = React.useState<Record<string, Way>>({});

  // Read inside the stable callbacks without re-creating them: the nodes'
  // callbacks must keep one identity or every node re-renders.
  const walkRef = React.useRef(walkState);
  walkRef.current = walkState;
  const loadRef = React.useRef(load);
  loadRef.current = load;
  const graphRef = React.useRef(graph);
  graphRef.current = graph;
  const anchorRef = React.useRef<({ key: string } & Position) | null>(null);
  const framedRef = React.useRef(framed);
  /** Someone clicked: from here on the viewport is theirs. */
  const touchedRef = React.useRef(false);
  const askedRef = React.useRef(new Set<string>());
  const inflightRef = React.useRef(new Set<string>());

  // What is unfolded as of the last click. A kept one comes back through the
  // URL a moment later, and a second click must not start from the old one.
  const unfoldedRef = React.useRef(unfolded);
  React.useEffect(() => {
    unfoldedRef.current = unfolded;
  }, [unfolded]);
  const keptRef = React.useRef(kept);
  keptRef.current = kept;
  const change = React.useCallback(
    (next: Unfolded) => {
      touchedRef.current = true;
      if (next === unfoldedRef.current) return;
      unfoldedRef.current = next;
      if (keptRef.current) keptRef.current.onChange(sameUnfolded(next, initial) ? null : next);
      else setLocal(next);
    },
    [initial],
  );

  /** The node unfolded last, by a click or a side: what a plain click on another folds. */
  const lastRef = React.useRef<string | null>(null);

  const anchorAt = React.useCallback((key: string) => {
    const at = onScreen.current.get(key);
    anchorRef.current = at ? { key, ...at } : null;
  }, [onScreen]);

  /** Ask for what is not loaded yet around a node, once at a time. */
  const request = React.useCallback(
    async (key: string, way: Way) => {
      if (!(key in graphRef.current.nodes) || inflightRef.current.has(key)) return;
      const wanted = directionsOf(way).filter((direction) => walkRef.current(key, direction) === "more");
      if (wanted.length === 0) return;
      const walking: Way = wanted.length === 2 ? "both" : wanted[0];

      inflightRef.current.add(key);
      for (const direction of wanted) askedRef.current.add(`${key}:${direction}`);
      setExpanding((busy) => ({ ...busy, [key]: walking }));
      try {
        await loadRef.current(key, walking);
      } catch (error) {
        anchorRef.current = null;
        reportError(error, errorTitle);
      } finally {
        inflightRef.current.delete(key);
        setExpanding((busy) => {
          const { [key]: _done, ...rest } = busy;
          return rest;
        });
      }
    },
    [errorTitle],
  );

  const unfold = React.useCallback(
    (key: string, way: Way) => {
      if (!(key in graphRef.current.nodes)) return Promise.resolve();
      anchorAt(key);
      change(setUnfolded(unfoldedRef.current, key, way, true));
      return request(key, way);
    },
    [anchorAt, change, request],
  );

  const fold = React.useCallback(
    (key: string, way: Way) => {
      anchorAt(key);
      change(setUnfolded(unfoldedRef.current, key, way, false));
    },
    [anchorAt, change],
  );

  // What is drawn of everything loaded. The same picture object while
  // nothing drawn changes (a click that unfolded nothing new, a step that
  // only marked a node as walked), so it is not laid out again.
  const pictureRef = React.useRef<G | null>(null);
  const explored = React.useMemo(() => {
    const next = exploreGraph(graph, unfolded);
    const previous = pictureRef.current;
    const picture = previous && samePicture(previous, next.graph) ? previous : next.graph;
    pictureRef.current = picture;
    return { picture, sides: next.sides };
    // `samePicture` is a pure comparison, fixed per canvas.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [graph, unfolded]);
  const exploredRef = React.useRef(explored);
  exploredRef.current = explored;

  // A kept picture names nodes that may not be loaded: after a link, a reload,
  // or a step forward. What is drawn and unfolded is asked for, and as each
  // answer brings the next nodes in, so are they. Each side once, so a failed one
  // waits for a click. The start is never asked for: the page's own answer was
  // it, and what it left out (a path's other branches) it left out on purpose.
  const keeps = kept !== undefined;
  React.useEffect(() => {
    if (!keeps) return;
    for (const key of Object.keys(explored.sides)) {
      const open = unfolded[key];
      if (!open || (!!open.up === !!initial[key]?.up && !!open.down === !!initial[key]?.down)) continue;
      const wanted = (["up", "down"] as const).filter(
        (direction) =>
          open[direction] && !askedRef.current.has(`${key}:${direction}`) && walkRef.current(key, direction) === "more",
      );
      if (wanted.length === 0) continue;
      void request(key, wanted.length === 2 ? "both" : wanted[0]).then(() => {
        if (!touchedRef.current && !framed) framedRef.current = false;
      });
    }
  }, [keeps, explored, unfolded, initial, request, framed]);

  const toggleSide = React.useCallback(
    (key: string, direction: Direction) => {
      const side = exploredRef.current.sides[key]?.[direction];
      if (side?.unfolded && side.shown > 0) fold(key, direction);
      else {
        lastRef.current = key;
        void unfold(key, direction);
      }
    },
    [fold, unfold],
  );

  const toggleNode = React.useCallback(
    (keys: string | string[], { alone = false }: { alone?: boolean } = {}) => {
      const all = (Array.isArray(keys) ? keys : [keys]).filter((key) => exploredRef.current.sides[key]);
      if (all.length === 0) return;
      anchorAt(all[0]);
      const hiding = all.some((key) =>
        hidesAnything(exploredRef.current.sides[key], (direction) => walkRef.current(key, direction)),
      );
      let start = unfoldedRef.current;
      if (hiding && alone) start = foldsAway(graphRef.current, start, lastRef.current, all, initial);
      change(all.reduce((next, key) => setUnfolded(next, key, "both", hiding), start));
      if (hiding) {
        lastRef.current = all[0];
        for (const key of all) void request(key, "both");
      } else if (all.includes(lastRef.current ?? "")) lastRef.current = null;
    },
    [anchorAt, change, request, initial],
  );

  const foldAll = React.useCallback(
    (to?: Unfolded) => {
      anchorAt(graphRef.current.root);
      change(to ?? initial);
    },
    [anchorAt, change, initial],
  );

  const controlOf = React.useCallback(
    (key: string, direction: Direction) =>
      sideControl(exploredRef.current.sides[key]?.[direction], walkRef.current(key, direction)),
    [],
  );

  const placed = React.useCallback(
    (positions: Map<string, Position>) => {
      const anchor = anchorRef.current;
      // Held while its node is still loading: what is already loaded is drawn
      // at once, and the server's answer is a second layout around it.
      if (anchor && !inflightRef.current.has(anchor.key)) anchorRef.current = null;
      return alignLayout(positions, anchor, onScreen.current, graphRef.current.root);
    },
    [onScreen],
  );
  const dropAnchor = React.useCallback(() => {
    anchorRef.current = null;
  }, []);

  const settle = React.useCallback((instance: Viewport) => {
    if (framedRef.current) return;
    framedRef.current = true;
    instance.fitView({ padding: 0.2, maxZoom: 1 });
  }, []);

  const canFoldAll = !sameUnfolded(unfolded, initial);

  return {
    picture: explored.picture,
    sides: explored.sides,
    unfolded,
    expanding,
    unfold,
    fold,
    toggleSide,
    toggleNode,
    foldAll,
    canFoldAll,
    controlOf,
    placed,
    dropAnchor,
    anchorAt,
    settle,
  };
};

/**
 * A new layout, moved into the frame of what is on screen. With an `anchor`
 * (the node someone clicked, and where it was), the layout moves so that node
 * lands exactly there, and new nodes grow out of it (`origin`). Without one (a
 * filter changed, a refetch), it moves so the root (or else the first node
 * still drawn) stays where it is: a layout engine answers in its own
 * coordinates every time, and without this the whole graph would slide by
 * however far earlier unfolds moved it.
 */
export const alignLayout = (
  positions: Map<string, Position>,
  anchor: ({ key: string } & Position) | null,
  onScreen: Map<string, Position>,
  root: string,
): { positions: Map<string, Position>; origin: Position | null } => {
  const shift = (key: string, to: Position) => {
    const now = positions.get(key)!;
    const dx = to.x - now.x;
    const dy = to.y - now.y;
    if (dx === 0 && dy === 0) return positions;
    return new Map([...positions].map(([id, at]) => [id, { x: at.x + dx, y: at.y + dy }]));
  };
  if (anchor && positions.has(anchor.key)) {
    return { positions: shift(anchor.key, anchor), origin: { x: anchor.x, y: anchor.y } };
  }
  const still = positions.has(root) && onScreen.has(root) ? root : [...positions.keys()].find((key) => onScreen.has(key));
  return { positions: still ? shift(still, onScreen.get(still)!) : positions, origin: null };
};
