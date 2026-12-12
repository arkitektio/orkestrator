import { Background, Controls, type Edge, MarkerType, Panel, ReactFlow, type ReactFlowInstance } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import React from "react";
import { useNavigate } from "react-router-dom";
import type { EntityGraphFragment, EntityGraphLineage } from "../../api/graphql";
import { useTween } from "../explore/useTween";
import { GraphSelection, StackSelection } from "./GraphSelection";
import { EVENT_COLORS, LANE, type LaneNode, laneNodeTypes, stepWidth } from "./LaneNodes";
import { lineageLanes } from "./lineageLanes";
import { INCLUDE } from "./pictures";
import { useEntityGraph } from "./useEntityGraph";

type XY = { x: number; y: number };

const arrow = { type: MarkerType.ArrowClosed, width: 12, height: 12, color: "currentColor" };

/** The centre line of a row (heads sit on half rows: under the event that made them, above their first). */
const rowY = (row: number) => (row + 1) * LANE.row;
const laneX = (column: number) => column * LANE.width + (LANE.width - LANE.tile) / 2;

/**
 * The lineage of things on a time axis (`lineageLanes`), read top to bottom:
 * a lane per thing, time running down, every event one step in its row with
 * its protocol's symbol and a port per role, the lanes' lines running into its
 * top and on out of its bottom, what it made hanging under it. The start's
 * lanes (where it came from, what came of it) are drawn full; the rest quieter.
 *
 * Click a thing or a step with a "+" to load what is around it; click again
 * to fold it. A stack of things one event made is drawn each on click.
 * Shift-click only selects.
 */
export const EntityLineageFlow = ({ answer, lineage }: { answer: EntityGraphFragment; lineage: EntityGraphLineage }) => {
  const navigate = useNavigate();
  const { state, loading, origin, toggle, togglePort, openPorts } = useEntityGraph(answer, INCLUDE.lineage, lineage);
  // The tiles keep one callback; it always reaches the latest graph.
  const portRef = React.useRef(togglePort);
  portRef.current = togglePort;
  const [instance, setInstance] = React.useState<ReactFlowInstance<LaneNode, Edge> | null>(null);
  const [opened, setOpened] = React.useState<ReadonlySet<string>>(new Set());
  const [selected, setSelected] = React.useState<string | null>(null);

  const lanes = React.useMemo(() => lineageLanes(state, opened, openPorts), [state, opened, openPorts]);
  const colorOf = React.useMemo(() => new Map(lanes.types.map((type, index) => [type.key, EVENT_COLORS[index % EVENT_COLORS.length]!])), [lanes.types]);

  const onScreen = React.useRef(new Map<string, XY>());
  const layout = React.useMemo(() => {
    const laneById = new Map(lanes.lanes.map((lane) => [lane.id, lane]));
    const quiet = (on: boolean) => lanes.spine.size > 0 && !on;
    const cols = lanes.lanes.map((lane) => lane.column);
    const left = cols.length ? Math.min(...cols) : 0;
    const width = ((cols.length ? Math.max(...cols) : 0) - left + 1) * LANE.width;
    const flags = { selected: false, unfolded: false, loading: false };

    // Each step over the middle of the lanes it draws lines to; steps of one moment kept apart.
    const centreOf = (laneId: string) => laneX(laneById.get(laneId)!.column) + LANE.tile / 2;
    const stepAt = new Map<string, XY>();
    const byRow = new Map<number, typeof lanes.steps>();
    for (const step of lanes.steps) byRow.set(step.row, [...(byRow.get(step.row) ?? []), step]);
    for (const [row, steps] of byRow) {
      const placed = steps
        .map((step) => ({
          step,
          centre: step.lanes.length ? step.lanes.reduce((sum, id) => sum + centreOf(id), 0) / step.lanes.length : LANE.tile / 2,
        }))
        .sort((a, b) => a.centre - b.centre);
      let edge = -Infinity;
      for (const { step, centre } of placed) {
        const x = Math.max(centre - stepWidth(step) / 2, edge + 24);
        stepAt.set(step.id, { x, y: rowY(row) - LANE.step / 2 });
        edge = x + stepWidth(step);
      }
    }

    // The dates sit left of everything, a wide step included.
    const leftmost = Math.min(laneX(left), ...[...stepAt.values()].map((at) => at.x));
    const rightmost = Math.max(laneX(left) + width, ...lanes.steps.map((step) => stepAt.get(step.id)!.x + stepWidth(step)));

    const nodes: LaneNode[] = [
      ...lanes.rows.map(
        (row): LaneNode => ({
          id: `tick:${row.index}`,
          type: "tick",
          position: { x: leftmost - LANE.gutter, y: rowY(row.index) - 16 },
          data: { row, span: rightmost - leftmost + LANE.gutter },
          selectable: false,
          draggable: false,
        }),
      ),
      ...lanes.lanes.map(
        (lane): LaneNode => ({
          id: lane.id,
          type: "head",
          position: { x: laneX(lane.column), y: rowY(lane.born) - LANE.head / 2 },
          width: LANE.tile,
          height: LANE.head,
          data: { lane, ...flags, onSpine: lanes.spine.has(lane.id), quiet: quiet(lanes.spine.has(lane.id)) },
        }),
      ),
      ...lanes.steps.map((step): LaneNode => {
        const on = step.lanes.some((id) => lanes.spine.has(id));
        return {
          id: step.id,
          type: "step",
          position: stepAt.get(step.id)!,
          width: stepWidth(step),
          height: LANE.step,
          data: {
            step,
            color: colorOf.get(step.type)!,
            ...flags,
            onSpine: on,
            quiet: quiet(on),
            onPort: (port) => portRef.current(step.event, port),
            openPorts: new Set(),
            loadingPort: null,
          },
        };
      }),
    ];

    // Every line goes down: out of a bottom port, into a top one.
    const edges = lanes.links.map((link): Edge => {
      const on = lanes.spine.has(link.lane);
      return {
        id: link.id,
        source: link.source,
        sourceHandle: link.sourceHandle,
        target: link.target,
        targetHandle: link.targetHandle,
        type: "smoothstep",
        label: link.label,
        labelStyle: { fontSize: 10, fill: on ? "var(--primary)" : "currentColor" },
        labelBgStyle: { fill: "var(--background)", fillOpacity: 0.9 },
        labelBgPadding: [4, 2],
        zIndex: on ? 1 : 0,
        style: on
          ? { stroke: "var(--primary)", strokeWidth: link.kind === "made" ? 2.25 : 2.5 }
          : { stroke: "currentColor", strokeWidth: link.kind === "made" ? 1.75 : 2, opacity: lanes.spine.size ? 0.45 : 1 },
        markerEnd: on ? { ...arrow, color: "var(--primary)" } : arrow,
      };
    });

    // Grow what is new out of what was clicked (its head, or its step), and keep that where it is on
    // screen, the start when nothing was clicked: what is new comes in around it.
    const key = origin.current;
    origin.current = null;
    const clicked = key
      ? nodes.find((node) => (node.type === "head" && node.data.lane.things.some((thing) => thing.key === key)) || (node.type === "step" && node.id === key))?.id
      : undefined;
    const anchor = [clicked, lanes.lanes.find((lane) => lane.root)?.id].find((id) => id && onScreen.current.has(id) && nodes.some((node) => node.id === id));
    if (anchor) {
      const was = onScreen.current.get(anchor)!;
      const now = nodes.find((node) => node.id === anchor)!.position;
      const dx = was.x - now.x;
      const dy = was.y - now.y;
      if (dx || dy) for (const node of nodes) node.position = { x: node.position.x + dx, y: node.position.y + dy };
    }
    return { nodes, edges, origin: clicked ? (onScreen.current.get(clicked) ?? null) : null };
  }, [lanes, colorOf, origin]);

  const tween = useTween(layout, onScreen);

  // Frame the start's lanes once, when first drawn (everything, when there are none).
  const framed = React.useRef(false);
  React.useEffect(() => {
    if (framed.current || !instance || tween.nodes.length === 0) return;
    framed.current = true;
    const path = tween.nodes.filter((node) => node.type !== "tick" && (node.type === "head" ? lanes.spine.has(node.id) : node.type === "step" && node.data.step.lanes.some((id) => lanes.spine.has(id))));
    requestAnimationFrame(() => instance.fitView({ padding: 0.15, maxZoom: 1.1, ...(path.length ? { nodes: path.map(({ id }) => ({ id })) } : {}) }));
  }, [instance, tween.nodes, lanes.spine]);

  const keyOf = (node: LaneNode): string | null =>
    node.type === "head" ? (node.data.lane.things.length === 1 ? node.data.lane.things[0]!.key : null) : node.type === "step" ? node.id : null;

  const nodes = React.useMemo(
    () =>
      tween.nodes.map((node): LaneNode => {
        if (node.type === "tick") return node;
        const key = keyOf(node);
        return {
          ...node,
          data: {
            ...node.data,
            selected: node.id === selected,
            unfolded: !!key && state.unfolded.includes(key),
            loading: !!key && loading === key,
            ...(node.type === "step" ? { openPorts, loadingPort: loading } : {}),
          },
        } as LaneNode;
      }),
    [tween.nodes, selected, state.unfolded, loading, openPorts],
  );

  const activate = (node: LaneNode) => {
    if (node.type === "head" && node.data.lane.things.length > 1) {
      origin.current = node.data.lane.things[0]!.key;
      setOpened((current) => new Set([...current, node.data.lane.id]));
      return;
    }
    const key = keyOf(node);
    if (key) toggle(key);
  };

  const picked = selected ? nodes.find((node) => node.id === selected) : undefined;
  const things = lanes.lanes.reduce((n, lane) => n + lane.things.length, 0);
  const events = lanes.steps.length;

  return (
    // `text-muted-foreground` colours the lines, which stroke with currentColor.
    <div className="relative h-full w-full text-muted-foreground">
      <ReactFlow<LaneNode, Edge>
        nodes={nodes}
        edges={tween.edges}
        nodeTypes={laneNodeTypes}
        onInit={setInstance}
        onNodeClick={(event, node) => {
          if (node.type === "tick") return;
          setSelected(node.id);
          if (!event.shiftKey) activate(node);
        }}
        onPaneClick={() => setSelected(null)}
        nodesDraggable={false}
        nodesConnectable={false}
        onlyRenderVisibleElements
        minZoom={0.1}
        proOptions={{ hideAttribution: true }}
      >
        <Background gap={16} size={1} />
        <Controls showInteractive={false} />
        {lanes.types.length > 0 && (
          <Panel position="top-left">
            <ul className="flex max-h-72 flex-col gap-1 overflow-y-auto rounded-md border bg-background/85 px-2 py-1.5 text-[11px] backdrop-blur">
              {lanes.types.map((type, index) => (
                <li key={type.key} className="flex items-center gap-1.5">
                  <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: EVENT_COLORS[index % EVENT_COLORS.length] }} />
                  <span className="max-w-40 truncate text-foreground">{type.label}</span>
                  {type.events > 1 && <span className="tabular-nums">×{type.events}</span>}
                </li>
              ))}
            </ul>
          </Panel>
        )}
        <Panel position="bottom-left" className="!ml-12">
          <div className="flex flex-col gap-0.5 rounded-md border bg-background/80 px-2 py-1 text-[10px] backdrop-blur">
            <span>
              {things} {things === 1 ? "thing" : "things"} · {events} {events === 1 ? "event" : "events"}
            </span>
            {state.truncated && <span>Not everything is shown. Click a tile with a + to load what is around it.</span>}
          </div>
        </Panel>
        {picked && picked.type !== "tick" && (
          <Panel position="top-right">
            {picked.type === "head" && picked.data.lane.things.length > 1 ? (
              <StackSelection members={picked.data.lane.things} onClose={() => setSelected(null)} />
            ) : (
              (() => {
                const node = picked.type === "head" ? picked.data.lane.things[0]! : picked.data.step.event;
                return (
                  <GraphSelection
                    node={node}
                    isRoot={state.roots.includes(node.key)}
                    unfolded={state.unfolded.includes(node.key)}
                    onToggle={() => toggle(node.key)}
                    onClose={() => setSelected(null)}
                    onGo={(path) => navigate(path)}
                    view="lineage"
                    used={picked.type === "step" ? picked.data.step.used : []}
                    data={picked.type === "step" ? picked.data.step.data : picked.data.lane.data}
                  />
                );
              })()
            )}
          </Panel>
        )}
      </ReactFlow>
    </div>
  );
};

export default EntityLineageFlow;
