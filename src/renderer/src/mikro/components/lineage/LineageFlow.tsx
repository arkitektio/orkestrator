import { StructureDisplay } from "@/core/smart/display/StructureDisplay";
import { Button } from "@/core/ui/button";
import {
  GetLineageDocument,
  GetLineageQuery,
  GetLineageQueryVariables,
  LineageNodeKind,
  Origin,
} from "@/mikro/api/graphql";
import { useMikro } from "@/mikro/api/funcs";
import {
  Background,
  Controls,
  MarkerType,
  Panel,
  ReactFlow,
  ReactFlowInstance,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { GitBranch, X } from "lucide-react";
import React from "react";
import { useNavigate } from "react-router-dom";
import { DATA_NODE_SIZE, fallbackPositions, HEADER_CENTRE, layoutLineage, lensRowCentre, TASK_NODE_SIZE } from "./layout";
import {
  IDENTIFIER_BY_KIND,
  KIND_LABEL,
  lensHandle,
  OUT_HANDLE,
  LineageAnswer,
  LineageState,
  lineageLink,
  mergeLineage,
  toFlow,
  walkState,
} from "./lineageGraph";
import { LineageFilterBar } from "./LineageFilterBar";
import { Way } from "../explore/explore";
import { FoldAllButton } from "../explore/FoldAllButton";
import { useExploration } from "../explore/useExploration";
import { useTween } from "../explore/useTween";
import { rootUnfolded, samePicture, sideControl, type Unfolded } from "./lineageExplore";
import { applyLineageFilter, EMPTY_FILTER, LineageFilter, lineageFacets } from "./lineageFilter";
import {
  edgeTypes,
  FlowNodeType,
  bandOf,
  heightOf,
  KIND_ICON,
  LineageEdgeType,
  nodeTypes,
  SMART_BY_KIND,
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

/**
 * The lineage around one object, as a left-to-right picture: files and data,
 * and between them the tasks that made each step.
 *
 * Opens with what the page asked for (the object's direct parents and
 * children) and is explored from there: clicking a tile unfolds it, asking
 * the server for its own parents and children and merging them in, so the
 * picture grows both ways from wherever someone clicks; clicking it again
 * folds what it brought in away (`explore/`). The "+" / "−" on a
 * tile's side does the same one way only. The picture is laid out again
 * around the change, but the clicked node stays where it was on screen, so
 * the graph grows around where someone is looking rather than jumping.
 */
/**
 * `openAll` opens every node of the answer at once, rather than the root
 * and its neighbours: a derived path's answer is the picture, not a start.
 */
export const LineageFlow = ({ answer, openAll = false }: { answer: LineageAnswer; openAll?: boolean }) => {
  const client = useMikro();
  const navigate = useNavigate();
  const [instance, setInstance] = React.useState<ReactFlowInstance<FlowNodeType, LineageEdgeType> | null>(null);

  // The page's answer is rooted at the root and walked one hop both ways.
  const [state, setState] = React.useState<LineageState>(() =>
    mergeLineage(null, answer, { key: answer.root, direction: "both" }),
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
  const onScreen = React.useRef(new Map<string, { x: number; y: number }>());
  const exploration = useExploration({
    onScreen,
    graph: state,
    initialUnfolded: () => (openAll ? allUnfolded(answer) : rootUnfolded(answer.root)),
    walkState: (key, direction) => walkState(state, key, direction),
    load,
    errorTitle: "Couldn't load more lineage",
    samePicture,
  });
  const { picture: graph, sides, expanding, toggleSide, toggleNode } = exploration;

  const [filter, setFilter] = React.useState<LineageFilter>(EMPTY_FILTER);
  const facets = React.useMemo(() => lineageFacets(graph), [graph]);
  const visible = React.useMemo(() => applyLineageFilter(graph, filter), [graph, filter]);
  const flow = React.useMemo(() => toFlow(visible.state), [visible.state]);
  const [positioned, setPositioned] = React.useState<Positioned | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    const place = (laid: Map<string, { x: number; y: number }>) => {
      const { positions, origin } = exploration.placed(laid);
      const at = (id: string) => positions.get(id) ?? { x: 0, y: 0 };
      setPositioned({
        nodes: flow.nodes.map((node): FlowNodeType =>
          node.type === "data"
            ? {
                id: node.id,
                type: "data",
                position: at(node.id),
                width: DATA_NODE_SIZE.width,
                height: heightOf(node.node),
                data: {
                  node: node.node,
                  isRoot: node.isRoot,
                  selected: false,
                  expanding: null,
                  up: null,
                  down: null,
                  onSide: toggleSide,
                },
              }
            : {
                id: node.id,
                type: "task",
                position: at(node.id),
                ...TASK_NODE_SIZE,
                data: { taskId: node.taskId, inputs: node.inputs, outputs: node.outputs, actionName: node.actionName, selected: false },
              },
        ),
        edges: flow.edges.map((edge) => ({
          id: edge.id,
          source: edge.source,
          sourceHandle: edge.sourceHandle,
          target: edge.target,
          type: "lineage",
          markerEnd: marker,
          data: { label: edge.label, unmappable: edge.unmappable, judged: edge.judged },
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
              height: heightOf(node.node),
              // Every lens row is a port, at the y its row is drawn at; the
              // tile's own out-port serves a node with no lens (a file).
              ports: [
                { handle: OUT_HANDLE, y: HEADER_CENTRE },
                ...node.node.lenses.map((lens, index) => ({ handle: lensHandle(lens.id), y: lensRowCentre(index, bandOf(node.node)) })),
              ],
            }
          : { id: node.id, type: node.type },
      ),
      flow.edges,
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
              height: node.type === "data" ? heightOf(node.node) : undefined,
            })),
          ),
        );
      });
    return () => {
      cancelled = true;
    };
    // `placed` / `dropAnchor` are stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flow, toggleSide]);

  // Each layout moves in from what is on screen: tiles slide to their new
  // places, new ones grow out of the tile that was unfolded, folded ones go
  // back into it. The unfolded tile itself stays where it is (`placed`).
  const tween = useTween(positioned, onScreen);

  // Frame everything the first time.
  const { settle } = exploration;
  const drawn = tween.nodes.length > 0;
  React.useEffect(() => {
    if (drawn && instance) settle(instance);
  }, [drawn, instance, settle]);

  // What changes on every click (selection, the spinner, what is left to
  // unfold) is laid onto the positioned nodes here, so it never triggers a
  // layout.
  const nodes = React.useMemo(
    () =>
      tween.nodes.map((node): FlowNodeType =>
        node.type === "data"
          ? {
              ...node,
              data: {
                ...node.data,
                selected: node.id === selected,
                expanding: expanding[node.id] ?? null,
                up: sideControl(sides[node.id]?.up, walkState(state, node.id, "up")),
                down: sideControl(sides[node.id]?.down, walkState(state, node.id, "down")),
              },
            }
          : { ...node, data: { ...node.data, selected: node.id === selected } },
      ),
    [tween.nodes, selected, expanding, state, sides],
  );

  const counts = React.useMemo(() => {
    const data = Object.keys(visible.state.nodes).length;
    return { data, tasks: flow.nodes.length - data };
  }, [visible.state, flow]);

  return (
    // `text-muted-foreground` colours the edges, which stroke with currentColor.
    <div className="relative h-full w-full text-muted-foreground">
      <ReactFlow<FlowNodeType, LineageEdgeType>
        nodes={nodes}
        edges={tween.edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onInit={setInstance}
        onNodeClick={(event, node) => {
          setSelected(node.id);
          // A tile unfolds (its parents and children join the picture) or
          // folds back. Not on a shift-click, which (de)selects it for the
          // smart menu.
          if (node.type === "data" && !event.shiftKey) toggleNode(node.id);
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
        {!positioned && (
          <Panel position="top-center">
            <span className="rounded-md border bg-background/80 px-2 py-1 text-[10px] text-muted-foreground backdrop-blur">
              Laying out {flow.nodes.length} nodes…
            </span>
          </Panel>
        )}
        {facets.length > 0 && (
          <Panel position="top-left" className="max-w-[calc(100%-24rem)]">
            <LineageFilterBar facets={facets} filter={filter} onChange={setFilter} />
          </Panel>
        )}
        <Panel position="bottom-left">
          <div className="flex flex-col gap-0.5 rounded-md border bg-background/80 px-2 py-1 text-[10px] text-muted-foreground backdrop-blur">
            <span>
              {counts.data} {counts.data === 1 ? "object" : "objects"} · {counts.tasks}{" "}
              {counts.tasks === 1 ? "task" : "tasks"}
            </span>
            {(visible.hiddenEdges > 0 || visible.hiddenNodes > 0) && (
              <span>
                Filters hide {visible.hiddenEdges} {visible.hiddenEdges === 1 ? "step" : "steps"}
                {visible.hiddenNodes > 0 &&
                  ` and ${visible.hiddenNodes} ${visible.hiddenNodes === 1 ? "object" : "objects"}`}
                .
              </span>
            )}
            {exploration.canFoldAll && (
              <FoldAllButton name={state.nodes[state.root]?.name} onClick={() => exploration.foldAll()} />
            )}
            {state.truncated && (
              <span>Not everything is shown. Click a tile to load what is around it.</span>
            )}
          </div>
        </Panel>
        {selected && (
          <Panel position="top-right">
            <SelectionPanel
              state={state}
              selected={selected}
              onClose={() => setSelected(null)}
              onRecenter={(kind, id) => navigate(lineageLink(kind, id))}
            />
          </Panel>
        )}
      </ReactFlow>
    </div>
  );
};

/**
 * What the selected node is, and what can be done with it: its own display,
 * its object button (every local action and task that applies), and a way to
 * make it the root of the picture.
 */
const SelectionPanel = ({
  state,
  selected,
  onClose,
  onRecenter,
}: {
  state: LineageState;
  selected: string;
  onClose: () => void;
  onRecenter: (kind: LineageAnswer["nodes"][number]["kind"], id: string) => void;
}) => {
  const node = state.nodes[selected];
  const taskId = selected.startsWith("task:") ? selected.slice("task:".length) : node?.taskId;

  const close = (
    <Button variant="ghost" size="icon" className="h-6 w-6 shrink-0" onClick={onClose} aria-label="Close">
      <X className="h-3.5 w-3.5" />
    </Button>
  );

  if (!node) {
    return (
      <div className="flex w-80 flex-col gap-2 rounded-md border bg-popover p-3 text-popover-foreground shadow-md">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold">Task</span>
          {close}
        </div>
        <StructureDisplay identifier="@rekuest/task" id={taskId} variant="card" link fallback={<span className="text-xs text-muted-foreground">Task {taskId}</span>} />
      </div>
    );
  }

  const Icon = KIND_ICON[node.kind];
  const SmartObject = SMART_BY_KIND[node.kind];
  const identifier = IDENTIFIER_BY_KIND[node.kind];
  const judged = node.origin === Origin.Judged;
  // A collection's shapes may each be someone else's: its own creator judged none of them by making it.
  const drawing = judged && node.kind === LineageNodeKind.AnnotationCollection;

  return (
    <div className="flex w-80 flex-col gap-3 rounded-md border bg-popover p-3 text-popover-foreground shadow-md">
      <div className="flex items-center gap-2">
        <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
        <div className="flex min-w-0 flex-1 flex-col">
          {SmartObject ? (
            <SmartObject.DetailLink object={{ id: node.id }} className="truncate text-sm font-medium">
              {node.name || "Unnamed"}
            </SmartObject.DetailLink>
          ) : (
            <span className="truncate text-sm font-medium">{node.name || "Unnamed"}</span>
          )}
          <span className="text-[10px] uppercase tracking-wide text-muted-foreground">{KIND_LABEL[node.kind]}</span>
        </div>
        {close}
      </div>

      {identifier && <StructureDisplay identifier={identifier} id={node.id} variant="card" />}

      {(node.app || node.creator) && (
        <div className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1 text-xs">
          {node.app && (
            <>
              <span className="text-[10px] uppercase tracking-wide text-muted-foreground">Made with</span>
              <span className="truncate font-mono">
                {node.app.identifier ?? node.app.clientId}
                {node.app.version && <span className="text-muted-foreground"> {node.app.version}</span>}
              </span>
            </>
          )}
          {node.creator && (
            <>
              <span className="text-[10px] uppercase tracking-wide text-muted-foreground">{judged && !drawing ? "Judged by" : "Made for"}</span>
              <StructureDisplay identifier="@lok/user" id={node.creator} variant="inline" fallback={<span>{node.creator}</span>} />
            </>
          )}
        </div>
      )}

      {(drawing || (!judged && node.restsOnJudged)) && (
        <p className="text-xs text-muted-foreground">
          {drawing ? "Holds shapes a person judged." : "Made from something a person judged."}
        </p>
      )}

      {taskId && (
        <div className="flex flex-col gap-1">
          <span className="text-[10px] uppercase tracking-wide text-muted-foreground">Made by</span>
          <StructureDisplay identifier="@rekuest/task" id={taskId} variant="inline" link fallback={<span className="text-xs text-muted-foreground">Task {taskId}</span>} />
        </div>
      )}

      <div className="flex flex-row flex-wrap gap-2">
        {SmartObject && <SmartObject.ObjectButton object={{ id: node.id }} />}
        {node.key !== state.root && (
          <Button variant="outline" size="sm" onClick={() => onRecenter(node.kind, node.id)}>
            <GitBranch className="mr-2 h-3.5 w-3.5" />
            Lineage from here
          </Button>
        )}
      </div>
    </div>
  );
};

export default LineageFlow;

/** Every node of an answer opened downward, and the root both ways. */
const allUnfolded = (answer: LineageAnswer): Unfolded => ({
  ...Object.fromEntries(answer.nodes.map((node) => [node.key, { down: true as const }])),
  ...rootUnfolded(answer.root),
});
