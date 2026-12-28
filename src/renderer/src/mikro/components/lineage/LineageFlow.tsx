import { useEntryMemory } from "@/core/tabs/entryMemory";
import { parseAsString, parseAsStringLiteral, useQueryState } from "@/core/util/hooks/use-search-param-state";
import {
  GetLineageDocument,
  GetLineageQuery,
  GetLineageQueryVariables,
  LineageNodeKind,
} from "@/mikro/api/graphql";
import { useMikro } from "@/mikro/api/funcs";
import {
  Background,
  Controls,
  MarkerType,
  Panel,
  ReactFlow,
  ReactFlowInstance,
  type Viewport,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { cn } from "@/core/util/utils";
import React from "react";
import { useNavigate } from "react-router-dom";
import { DATA_NODE_SIZE, fallbackPositions, HEADER_CENTRE, layoutLineage, lensRowCentre, LABEL_SIZE } from "./layout";
import {
  lensHandle,
  OUT_HANDLE,
  LineageAnswer,
  LineageState,
  lineageLink,
  mergeLineage,
  titleOf,
  toFlow,
  walkState,
} from "./lineageGraph";
import { LineageFilterBar } from "./LineageFilterBar";
import { Way } from "../explore/explore";
import { FoldAllButton } from "../explore/FoldAllButton";
import { useExploration } from "../explore/useExploration";
import { useTween } from "../explore/useTween";
import { parseUnfolded, rootUnfolded, samePicture, serializeUnfolded, sideControl, type Unfolded } from "./lineageExplore";
import { applyLineageFilter, lineageFacets, parseFilter, serializeFilter } from "./lineageFilter";
import { type Bundle, describeBundle, GROUPINGS, groupOf, legendOf } from "./lineageBundles";
import { GroupLegend } from "./GroupLegend";
import { stepsOf } from "./lineageSteps";
import { StepDetails } from "./TileDetails";
import {
  edgeTypes,
  FlowNodeType,
  bandOf,
  heightOf,
  LineageEdgeType,
  nodeTypes,
  DIMMED,
  GROUP_COLOR_VARS,
  groupColor,
} from "./LineageNodes";

// `currentColor`, resolved against the wrapper's `text-muted-foreground`; see
// CoordinateGraphFlow for why not `hsl(var(--…))`.
const marker = { type: MarkerType.ArrowClosed, width: 14, height: 14, color: "currentColor" };

type Positioned = {
  nodes: FlowNodeType[];
  edges: LineageEdgeType[];
  /** Where new tiles grow out of: the tile that was unfolded. */
  origin: { x: number; y: number } | null;
};

/** What a history entry keeps of its picture, so coming back to it shows it at once, where it was. */
type Kept = { state?: LineageState; positions?: Map<string, { x: number; y: number }>; viewport?: Viewport };

/**
 * The lineage around one object, as a left-to-right picture: files and data as
 * tiles, and every derivation as an edge between two of them that says what kind
 * it is, with the function and app that did it below (`lineageSteps.ts` has the
 * rules). `?group=` groups the edges by kind, function, app, role, task or
 * person: a colour each, and a bundle where they join the same objects
 * (`lineageBundles.ts`).
 *
 * Opens with what the page asked for (the object's direct parents and
 * children) and is explored from there: clicking a tile unfolds it, asking
 * the server for its own parents and children and merging them in, so the
 * picture grows both ways from wherever someone clicks; clicking it again
 * folds what it brought in away (`explore/`). The "+" / "−" on a
 * tile's side does the same one way only. The picture is laid out again
 * around the change, but the clicked node stays where it was on screen, so
 * the graph grows around where someone is looking rather than jumping.
 *
 * What is unfolded is in the page's URL (`?open=`), each change a step of its
 * own in Back. So Back undoes an unfold, coming back from an object's page
 * shows the picture as it was left, and a copied link opens the same one. The
 * filters (`?hide=`) and the grouping are there too, but take no step in Back.
 *
 * `openAll` opens every node of the answer at once, rather than the root
 * and its neighbours: a derived path's answer is the picture, not a start.
 */
export const LineageFlow = ({ answer, openAll = false }: { answer: LineageAnswer; openAll?: boolean }) => {
  const client = useMikro();
  const navigate = useNavigate();
  const [open, setOpen] = useQueryState("open", parseAsString, { history: "push" });
  const [hide, setHide] = useQueryState("hide", parseAsString);
  const [by, setBy] = useQueryState("group", parseAsStringLiteral(GROUPINGS));

  // A path's picture is its whole answer, asked again: only the explored graph is kept.
  const memory = useEntryMemory(openAll ? null : `lineage:${answer.root}`) as Kept | null;
  const [back] = React.useState<Kept>(() => ({ ...memory }));
  const [instance, setInstance] = React.useState<ReactFlowInstance<FlowNodeType, LineageEdgeType> | null>(null);

  // The page's answer is rooted at the root and walked one hop both ways.
  const [state, setState] = React.useState<LineageState>(() =>
    mergeLineage(back.state ?? null, answer, { key: answer.root, direction: "both" }),
  );
  // A refetch of the same root folds in. (A new root is a new graph: the page
  // keys this component by root, so it never arrives here.)
  const merged = React.useRef(answer);
  React.useEffect(() => {
    if (merged.current === answer) return;
    merged.current = answer;
    setState((current) => mergeLineage(current, answer, { key: answer.root, direction: "both" }));
  }, [answer]);

  const [selected, setSelected] = React.useState<string | null>(null);
  const stateRef = React.useRef(state);
  stateRef.current = state;

  /**
   * Ask the server for what is around a node, only the directions with
   * something left to load (the hook decides which), and merge it in.
   */
  const load = React.useCallback(
    async (key: string, way: Way) => {
      const node = stateRef.current.nodes[key];
      if (!node) return;
      const { data } = await client.query<GetLineageQuery, GetLineageQueryVariables>({
        query: GetLineageDocument,
        variables: {
          start: { kind: node.kind, id: node.id },
          up: way === "down" ? 0 : 1,
          down: way === "up" ? 0 : 1,
        },
        // Each answer is merged into the graph once; caching it would only
        // keep a second, unnormalized copy.
        fetchPolicy: "no-cache",
      });
      setState((latest) => mergeLineage(latest, data.lineage, { key, direction: way }));
    },
    [client],
  );

  /** Where every tile is drawn right now, kept by the tween. */
  const onScreen = React.useRef(new Map(back.positions));
  const unfolded = React.useMemo(() => (open === null ? null : parseUnfolded(open)), [open]);
  const exploration = useExploration({
    onScreen,
    graph: state,
    initialUnfolded: () => (openAll ? allUnfolded(answer) : rootUnfolded(answer.root)),
    walkState: (key, direction) => walkState(state, key, direction),
    load,
    errorTitle: "Couldn't load more lineage",
    samePicture,
    kept: { value: unfolded, onChange: (next) => setOpen(next && serializeUnfolded(next)) },
    framed: back.viewport !== undefined,
  });
  const { picture: graph, sides, expanding, toggleSide, toggleNode } = exploration;

  // Written when this entry is left, for another page or for the next unfold.
  // A layout effect: React Flow resets its viewport in a passive one as it unmounts.
  const instanceRef = React.useRef(instance);
  instanceRef.current = instance;
  React.useLayoutEffect(
    () => () => {
      if (!memory) return;
      memory.state = stateRef.current;
      // eslint-disable-next-line react-hooks/exhaustive-deps
      memory.positions = onScreen.current;
      memory.viewport = instanceRef.current?.getViewport();
    },
    [memory],
  );

  const filter = React.useMemo(() => parseFilter(hide), [hide]);
  const facets = React.useMemo(() => lineageFacets(graph), [graph]);
  const visible = React.useMemo(() => applyLineageFilter(graph, filter), [graph, filter]);
  const flow = React.useMemo(() => toFlow(visible.state, { by }), [visible.state, by]);
  const steps = React.useMemo(() => stepsOf(visible.state), [visible.state]);
  // Colours go by everything loaded, so neither a filter nor a fold repaints a group.
  const loadedSteps = React.useMemo(() => stepsOf(state), [state]);
  const legend = React.useMemo(() => legendOf(loadedSteps, steps, by), [loadedSteps, steps, by]);
  const groupings = React.useMemo(
    () => GROUPINGS.filter((grouping) => grouping === by || loadedSteps.some((step) => groupOf(step, grouping))),
    [loadedSteps, by],
  );
  const [positioned, setPositioned] = React.useState<Positioned | null>(null);
  /** The selected tile, drawn unfolded: the layout makes room for its details. */
  const unfoldedTile = selected !== null && flow.nodes.some((node) => node.type === "data" && node.id === selected) ? selected : null;

  const recenter = React.useCallback(
    (kind: LineageNodeKind, id: string) => navigate(`${lineageLink(kind, id)}${by ? `?group=${by}` : ""}`),
    [navigate, by],
  );

  React.useEffect(() => {
    let cancelled = false;
    const place = (laid: Map<string, { x: number; y: number }>) => {
      const { positions, origin } = exploration.placed(laid);
      const at = (id: string) => positions.get(id) ?? { x: 0, y: 0 };
      setPositioned({
        nodes: flow.nodes.map((node): FlowNodeType => {
          const placedAt = { id: node.id, position: at(node.id) };
          if (node.type === "label")
            return {
              ...placedAt,
              type: "label",
              ...LABEL_SIZE,
              // Only the word itself is clickable: around it the line is.
              style: { pointerEvents: "none" },
              data: { bundle: node.bundle, by, selected: false, dimmed: false },
            };
          return {
            ...placedAt,
            type: "data",
            width: DATA_NODE_SIZE.width,
            height: heightOf(node.node, node.id === unfoldedTile),
            data: {
              node: node.node,
              isRoot: node.isRoot,
              selected: false,
              expanding: null,
              up: null,
              down: null,
              onSide: toggleSide,
              onRecenter: recenter,
            },
          };
        }),
        edges: flow.edges.map((edge) => ({
          id: edge.id,
          source: edge.source,
          sourceHandle: edge.sourceHandle,
          target: edge.target,
          type: "lineage",
          data: { step: edge.step, via: edge.via, group: edge.group, strong: false, dimmed: false },
        })),
        origin,
      });
    };

    layoutLineage(
      flow.nodes.map((node) =>
        node.type === "data"
          ? {
              id: node.id,
              type: node.type,
              height: heightOf(node.node, node.id === unfoldedTile),
              // Every lens row is a port, at the y its row is drawn at; the
              // tile's own out-port serves a node with no lens (a file).
              ports: [
                { handle: OUT_HANDLE, y: HEADER_CENTRE },
                ...node.node.lenses.map((lens, index) => ({
                  handle: lensHandle(lens.id),
                  y: lensRowCentre(index, bandOf(node.node, node.id === unfoldedTile)),
                })),
              ],
            }
          : { id: node.id, type: node.type },
      ),
      flow.links,
      // Warm: what is drawn starts where it is on screen, so an unfold moves
      // what is new and only nudges the rest.
      new Map(onScreen.current),
    )
      .then((positions) => {
        if (!cancelled) place(positions);
      })
      .catch((error) => {
        if (cancelled) return;
        console.error("[Lineage] layout failed", error);
        // Badly placed beats never placed: the nodes, in rough depth columns.
        exploration.dropAnchor();
        place(
          fallbackPositions(
            flow.nodes.map((node) => ({
              id: node.id,
              type: node.type,
              depth: node.type === "data" ? node.node.depth : undefined,
              height: node.type === "data" ? heightOf(node.node, node.id === unfoldedTile) : undefined,
            })),
          ),
        );
      });
    return () => {
      cancelled = true;
    };
    // `placed` / `dropAnchor` are stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flow, by, toggleSide, unfoldedTile, recenter]);

  // Each layout moves in from what is on screen: tiles slide to their new
  // places, new ones grow out of the tile that was unfolded, folded ones go
  // back into it. The unfolded tile itself stays where it is (`placed`).
  const tween = useTween(positioned, onScreen);

  // Frame everything once a layout has landed (`settle` knows when not to).
  const { settle } = exploration;
  const landed = positioned !== null && tween.nodes === positioned.nodes;
  React.useEffect(() => {
    if (landed && instance) settle(instance);
  }, [landed, positioned, instance, settle]);

  // The group pointed at in the legend, else the one clicked there. A value of
  // another grouping (or of a group no longer drawn) points at nothing.
  const [pointed, setPointed] = React.useState<string | null>(null);
  const [pinned, setPinned] = React.useState<string | null>(null);
  const inLegend = (value: string | null) => (legend.some((entry) => entry.group.value === value) ? value : null);
  const focus = inLegend(pointed) ?? inLegend(pinned);
  /** The label under the pointer: its lines stand out. */
  const [hovered, setHovered] = React.useState<string | null>(null);
  const colors = React.useMemo(() => new Map(legend.map((entry) => [entry.group.value, groupColor(entry.color)])), [legend]);
  /** The tiles the focused group's lines join; the rest step back with the other lines. */
  const touched = React.useMemo(
    () =>
      focus === null || !by
        ? null
        : new Set(steps.filter((step) => groupOf(step, by)?.value === focus).flatMap((step) => [step.source, step.target])),
    [focus, by, steps],
  );

  const edges = React.useMemo(
    () =>
      tween.edges.map((edge): LineageEdgeType => {
        const data = edge.data!;
        const color = data.group === null ? undefined : colors.get(data.group);
        const strong = data.step.id === selected || data.via === selected || data.via === hovered;
        return {
          ...edge,
          zIndex: strong ? 1 : 0,
          markerEnd: color ? { ...marker, color } : marker,
          data: { ...data, color, strong, dimmed: focus !== null && data.group !== focus },
        };
      }),
    [tween.edges, colors, selected, hovered, focus],
  );

  /**
   * What a selected line or bundle unfolds under its word. A line picked out
   * of a bundle's list unfolds alone, under the bundle's word.
   */
  const stepDetail = React.useCallback(
    (bundle: Bundle) => {
      const line = bundle.steps.find((step) => step.id === selected);
      const shown: Bundle = line && bundle.steps.length > 1 ? { id: line.id, steps: [line], group: null } : bundle;
      const said = describeBundle(shown);
      return (
        <StepDetails
          bundle={shown}
          taskId={said.taskId}
          fn={said.fn}
          onSelect={setSelected}
          nameOf={(key) => (state.nodes[key] && titleOf(state.nodes[key])) || "Unnamed"}
          lensOf={(key, lens) => state.nodes[key]?.lenses.find((candidate) => candidate.id === lens && !candidate.whole)?.label}
        />
      );
    },
    [selected, state],
  );

  // What changes on every click (selection, the spinner, what is left to
  // unfold) is laid onto the positioned nodes here, so it never triggers a
  // layout.
  const nodes = React.useMemo(
    () =>
      tween.nodes.map((node): FlowNodeType => {
        if (node.type === "label") {
          const group = node.data.bundle.group?.value ?? null;
          const isSelected = node.id === selected || node.data.bundle.steps.some((step) => step.id === selected);
          return {
            ...node,
            // Unfolded, its details lie over the tiles below it.
            zIndex: isSelected ? 10 : undefined,
            data: {
              ...node.data,
              color: group === null ? undefined : colors.get(group),
              selected: isSelected,
              dimmed: focus !== null && group !== focus,
              detail: isSelected ? stepDetail(node.data.bundle) : undefined,
            },
          };
        }
        return {
          ...node,
          style: touched && !touched.has(node.id) ? { ...node.style, opacity: DIMMED } : node.style,
          zIndex: node.id === selected ? 5 : undefined,
          data: {
            ...node.data,
            selected: node.id === selected,
            expanding: expanding[node.id] ?? null,
            up: sideControl(sides[node.id]?.up, walkState(state, node.id, "up")),
            down: sideControl(sides[node.id]?.down, walkState(state, node.id, "down")),
          },
        };
      }),
    [tween.nodes, selected, expanding, state, sides, colors, focus, touched, stepDetail],
  );

  const counts = React.useMemo(
    () => ({
      data: Object.keys(visible.state.nodes).length,
      steps: steps.length,
      tasks: new Set(steps.flatMap((step) => step.taskId ?? [])).size,
      unplaced: steps.some((step) => step.unmappable),
    }),
    [visible.state, steps],
  );

  return (
    // `text-muted-foreground` colours the edges, which stroke with currentColor.
    <div className={cn("relative h-full w-full text-muted-foreground", GROUP_COLOR_VARS)}>
      <ReactFlow<FlowNodeType, LineageEdgeType>
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onInit={setInstance}
        defaultViewport={back.viewport}
        onNodeClick={(event, node) => {
          setSelected(node.id);
          // A tile unfolds (its parents and children join the picture) or
          // folds back. Not on a shift-click, which (de)selects it for the
          // smart menu. A plain click folds the tile unfolded before, unless
          // this one hangs off it; ⌘/Ctrl keeps it open too.
          if (node.type === "data" && !event.shiftKey) toggleNode(node.id, { alone: !(event.metaKey || event.ctrlKey) });
        }}
        onEdgeClick={(_, edge) => setSelected(edge.data!.step.id)}
        onNodeMouseEnter={(_, node) => node.type === "label" && setHovered(node.id)}
        onNodeMouseLeave={() => setHovered(null)}
        onPaneClick={() => setSelected(null)}
        nodesDraggable={false}
        nodesConnectable={false}
        onlyRenderVisibleElements
        minZoom={0.1}
        proOptions={{ hideAttribution: true }}
      >
        <Background gap={16} size={1} />
        <Controls position="bottom-right" showInteractive={false} />
        {!positioned && (
          <Panel position="top-center">
            <span className="rounded-md border bg-background/80 px-2 py-1 text-[10px] text-muted-foreground backdrop-blur">
              Laying out {flow.nodes.length} nodes…
            </span>
          </Panel>
        )}
        {facets.length > 0 && (
          <Panel position="top-left" className="flex max-w-[calc(100%-2rem)] flex-col gap-1.5">
            <LineageFilterBar
              facets={facets}
              filter={filter}
              onChange={(next) => setHide(serializeFilter(next))}
              by={by}
              groupings={groupings}
              onByChange={setBy}
            />
            {by && legend.length > 0 && (
              <GroupLegend by={by} entries={legend} pinned={inLegend(pinned)} onPoint={setPointed} onPin={setPinned} />
            )}
          </Panel>
        )}
        <Panel position="bottom-left">
          <div className="flex flex-col gap-0.5 rounded-md border bg-background/80 px-2 py-1 text-[10px] text-muted-foreground backdrop-blur">
            <span>
              {counts.data} {counts.data === 1 ? "object" : "objects"} · {counts.steps}{" "}
              {counts.steps === 1 ? "step" : "steps"}
              {counts.tasks > 0 && ` · ${counts.tasks} ${counts.tasks === 1 ? "task" : "tasks"}`}
            </span>
            {counts.unplaced && (
              <span className="flex items-center gap-1.5">
                <span className="w-5 border-t-[1.5px] border-dashed border-current" /> cannot be placed through
              </span>
            )}
            {(visible.hiddenEdges > 0 || visible.hiddenNodes > 0) && (
              <span>
                Filters hide {visible.hiddenEdges} {visible.hiddenEdges === 1 ? "step" : "steps"}
                {visible.hiddenNodes > 0 &&
                  ` and ${visible.hiddenNodes} ${visible.hiddenNodes === 1 ? "object" : "objects"}`}
                .
              </span>
            )}
            {exploration.canFoldAll && (
              <FoldAllButton name={state.nodes[state.root] && titleOf(state.nodes[state.root])} onClick={() => exploration.foldAll()} />
            )}
            {state.truncated && (
              <span>Not everything is shown. Click a tile to load what is around it.</span>
            )}
          </div>
        </Panel>
      </ReactFlow>
    </div>
  );
};

export default LineageFlow;

/** Every node of an answer opened downward, and the root both ways. */
const allUnfolded = (answer: LineageAnswer): Unfolded => ({
  ...Object.fromEntries(answer.nodes.map((node) => [node.key, { down: true as const }])),
  ...rootUnfolded(answer.root),
});
