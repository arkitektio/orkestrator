import { cn } from "@/core/util/utils";
import { Popover, PopoverAnchor, PopoverContent } from "@/core/ui/popover";
import {
  Background,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
  type ReactFlowInstance,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { Box, Network, PenTool, Shapes, Table2, Grid3x3, type LucideIcon } from "lucide-react";
import { createContext, memo, type ReactNode, useContext, useEffect, useMemo, useState } from "react";

import { DATA_NODE_SIZE, fallbackPositions, HEADER_CENTRE, layoutLineage } from "../../components/lineage/layout";
import type { Entry } from "./candidates";
import type { StagedScene } from "./engine";
import { lineageView, type LineageViewNode } from "./lineageView";
import type { DerivationGraph } from "./spaceGraph";

const HIDDEN_HANDLE = "!h-0 !w-0 !min-h-0 !min-w-0 !border-0 !bg-transparent";

const ICON: Record<LineageViewNode["kind"], LucideIcon> = {
  dataset: Box,
  table: Table2,
  mesh: Shapes,
  network: Network,
  annotation: PenTool,
  sparse: Grid3x3,
  model: Box,
};

const NOUN: Record<LineageViewNode["kind"], string> = {
  dataset: "Dataset",
  table: "Measurement",
  mesh: "Meshes",
  network: "Network",
  annotation: "Annotations",
  sparse: "Sparse data",
  model: "Fixture",
};

type PickState = {
  open: string | null;
  setOpen: (key: string | null) => void;
  renderShowAs: (entry: Entry, close: () => void) => ReactNode;
};
const PickContext = createContext<PickState>({ open: null, setOpen: () => {}, renderShowAs: () => null });

type LineageNodeType = Node<LineageViewNode, "lineage">;

const LineageNode = memo(({ data }: NodeProps<LineageNodeType>) => {
  const { open, setOpen, renderShowAs } = useContext(PickContext);
  const Icon = ICON[data.kind];
  const entry = data.entry;
  const tile = (
    <div
      className={cn(
        "flex h-full w-full items-center gap-2 rounded-md border px-2 text-xs transition-colors",
        data.staged
          ? "border-primary bg-primary text-primary-foreground"
          : open === data.key
            ? "cursor-pointer border-primary bg-primary/10"
            : "cursor-pointer border-dashed bg-background hover:border-primary/60 hover:bg-primary/5",
      )}
      title={data.staged ? "In this scene" : "Show it in this scene…"}
    >
      <Handle type="target" position={Position.Left} style={{ top: HEADER_CENTRE }} className={HIDDEN_HANDLE} isConnectable={false} />
      <Icon className="h-4 w-4 shrink-0" />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-medium">{data.name}</span>
        <span className={cn("truncate text-[0.625rem]", data.staged ? "opacity-80" : "text-muted-foreground")}>
          {data.staged ? `${NOUN[data.kind]} · in this scene` : NOUN[data.kind]}
        </span>
      </div>
      <Handle type="source" position={Position.Right} style={{ top: HEADER_CENTRE }} className={HIDDEN_HANDLE} isConnectable={false} />
    </div>
  );
  if (!entry) return tile;
  return (
    <Popover open={open === data.key} onOpenChange={(next) => setOpen(next ? data.key : null)}>
      <PopoverAnchor asChild>{tile}</PopoverAnchor>
      <PopoverContent side="bottom" align="start" className="w-72 gap-1 p-2">
        {open === data.key && renderShowAs(entry, () => setOpen(null))}
      </PopoverContent>
    </Popover>
  );
});

const nodeTypes = { lineage: LineageNode };

// `currentColor`, resolved against each edge's own text colour (see LineageFlow).
const marker = { type: MarkerType.ArrowClosed, width: 14, height: 14, color: "currentColor" };

/**
 * What the scene's data was made from and what was made from it, as a small lineage
 * graph: what the scene draws is solid, what it could add is dashed. A click on one opens
 * a popover under it with what `renderShowAs` puts there (the Add derived dialog: how to
 * show it). Nothing here explores: it is the Add layer engine's own derivation graph.
 */
export const LineagePicker = ({
  graph,
  staged,
  entries,
  renderShowAs,
}: {
  graph: DerivationGraph;
  staged: StagedScene;
  /** The rows the list would offer under "↑" and "↓". */
  entries: readonly Entry[];
  /** The popover's content for an offered node; `close` folds it. */
  renderShowAs: (entry: Entry, close: () => void) => ReactNode;
}) => {
  const view = useMemo(() => lineageView(graph, staged, entries), [graph, staged, entries]);
  const [positions, setPositions] = useState<Map<string, { x: number; y: number }> | null>(null);
  const [instance, setInstance] = useState<ReactFlowInstance<LineageNodeType, Edge> | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const nodes = view.nodes.map((node) => ({ id: node.key, type: "data" as const }));
    const edges = view.edges.map((edge) => ({ id: edge.id, source: edge.source, target: edge.target }));
    layoutLineage(nodes, edges)
      .catch((error) => {
        console.warn("[AddLayer] lineage layout failed; placing nodes in a column", error);
        return fallbackPositions(nodes);
      })
      .then((placed) => !cancelled && setPositions(placed));
    return () => {
      cancelled = true;
    };
  }, [view]);

  useEffect(() => {
    if (positions && instance) requestAnimationFrame(() => instance.fitView({ padding: 0.15, maxZoom: 1 }));
  }, [positions, instance]);

  const nodes = useMemo(
    (): LineageNodeType[] =>
      positions
        ? view.nodes.map((node) => ({
            id: node.key,
            type: "lineage",
            position: positions.get(node.key) ?? { x: 0, y: 0 },
            ...DATA_NODE_SIZE,
            selectable: false,
            draggable: false,
            data: node,
          }))
        : [],
    [positions, view],
  );
  const edges = useMemo(
    (): Edge[] =>
      view.edges.map((edge) => ({
        id: edge.id,
        source: edge.source,
        target: edge.target,
        markerEnd: marker,
        className: "text-muted-foreground/60",
        style: { stroke: "currentColor", strokeDasharray: edge.indirect ? "4 4" : undefined },
      })),
    [view],
  );
  const pick = useMemo(() => ({ open, setOpen, renderShowAs }), [open, renderShowAs]);

  return (
    <div className="h-72 w-full shrink-0 overflow-hidden rounded-md border bg-muted/20">
      {positions ? (
        <PickContext.Provider value={pick}>
          <ReactFlow<LineageNodeType, Edge>
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            onInit={setInstance}
            onNodeClick={(_, node) => !node.data.staged && setOpen(open === node.id ? null : node.id)}
            onPaneClick={() => setOpen(null)}
            nodesConnectable={false}
            proOptions={{ hideAttribution: true }}
            minZoom={0.2}
          >
            <Background />
          </ReactFlow>
        </PickContext.Provider>
      ) : (
        <div className="flex h-full items-center justify-center text-xs text-muted-foreground">Laying out…</div>
      )}
    </div>
  );
};
