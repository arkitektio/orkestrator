import {
  lensSmart,
  MikroAnnotation,
  MikroArrayDataset,
  MikroFile,
  MikroMeshCollection,
  MikroScalarDataset,
  MikroSparseDataset,
  MikroTableDataset,
} from "@/core/linkers";
import { StructureDisplay } from "@/core/smart/display/StructureDisplay";
import { structureTabTarget } from "@/core/smart/tabTargets";
import { useTabActions } from "@/core/tabs/TabsProvider";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/core/ui/tooltip";
import { cn } from "@/core/util/utils";
import { LineageNodeKind, Origin } from "@/mikro/api/graphql";
import { dtypeBytes, formatBytes } from "@/mikro/specs";
import {
  BaseEdge,
  Edge,
  EdgeLabelRenderer,
  EdgeProps,
  getBezierPath,
  Handle,
  Node,
  NodeProps,
  Position,
} from "@xyflow/react";
import {
  Aperture,
  Box,
  Boxes,
  Cog,
  FileText,
  Grid3x3,
  LucideIcon,
  Sigma,
  Columns2,
  Network,
  PanelLeftOpen,
  PenTool,
  Shapes,
  Spline,
  Table2,
  UserRound,
} from "lucide-react";
import { memo, useMemo, useState } from "react";
import { ArraySchematic } from "../array/ArraySchematic";
import { chunkCount, SchematicAxis, sliceIntervals } from "../array/schematicGeometry";
import {
  DATA_NODE_SIZE,
  dataNodeHeight,
  HEADER_CENTRE,
  LENS_ROW_HEIGHT,
  LENS_ROWS_PADDING,
  SCHEMATIC_CAPTION_HEIGHT,
  SCHEMATIC_DRAWING_HEIGHT,
  SCHEMATIC_HEIGHT,
  TASK_NODE_SIZE,
} from "./layout";
import { plural, UnfoldButton } from "../explore/UnfoldButton";
import { SideControl } from "./lineageExplore";
import {
  Direction,
  Expansion,
  IDENTIFIER_BY_KIND,
  KIND_LABEL,
  LENS_TYPENAME,
  lensHandle,
  LineageNodeData,
  OUT_HANDLE,
} from "./lineageGraph";

export const KIND_ICON: Record<LineageNodeKind, LucideIcon> = {
  [LineageNodeKind.Dataset]: Box,
  [LineageNodeKind.File]: FileText,
  [LineageNodeKind.TableDataset]: Table2,
  [LineageNodeKind.SparseDataset]: Grid3x3,
  [LineageNodeKind.MeshCollection]: Shapes,
  [LineageNodeKind.NetworkCollection]: Network,
  [LineageNodeKind.AnnotationCollection]: PenTool,
  [LineageNodeKind.Fixture]: Box,
  [LineageNodeKind.Annotation]: Spline,
  [LineageNodeKind.ScalarDataset]: Sigma,
  [LineageNodeKind.Entity]: Boxes,
  [LineageNodeKind.EntityKind]: Shapes,
};

/**
 * The smart object behind a node kind: right-click menu, drag and selection
 * for free. A network or annotation collection has none, and is a plain tile.
 */
export const SMART_BY_KIND: Partial<Record<LineageNodeKind, typeof MikroArrayDataset>> = {
  [LineageNodeKind.Dataset]: MikroArrayDataset,
  [LineageNodeKind.File]: MikroFile,
  [LineageNodeKind.TableDataset]: MikroTableDataset,
  [LineageNodeKind.SparseDataset]: MikroSparseDataset,
  [LineageNodeKind.MeshCollection]: MikroMeshCollection,
  [LineageNodeKind.Annotation]: MikroAnnotation,
  [LineageNodeKind.ScalarDataset]: MikroScalarDataset,
};

export type DataNodeType = Node<
  {
    node: LineageNodeData;
    isRoot: boolean;
    selected: boolean;
    /** Being unfolded right now, and which way. */
    expanding: Expansion["direction"] | null;
    /** What each side offers (see `sideControl`): a "+", a "−", a "…" for capped, or nothing. */
    up: SideControl;
    down: SideControl;
    /** Unfold or fold one side: the canvas decides which from what is drawn. */
    onSide: (key: string, direction: Direction) => void;
  },
  "data"
>;

export type TaskNodeType = Node<
  { taskId: string; inputs: number; outputs: number; actionName?: string; selected: boolean },
  "task"
>;

export type LineageEdgeType = Edge<{ label?: string; unmappable: boolean; judged: boolean }, "lineage">;

// Zero-size and invisible: the line ends on the tile's edge, and there is
// nothing to grab — nothing here is connectable.
const HIDDEN_HANDLE = "!h-0 !w-0 !min-h-0 !min-w-0 !border-0 !bg-transparent";

/** What a side button says, in its tooltip and to a screen reader. */
const sideLabel = (side: "left" | "right", control: NonNullable<SideControl>) => {
  const what = side === "left" ? "what this was made from" : "what was made from this";
  const left = control.capped ? "; there are too many to draw, so some are left out" : "";
  if (control.action === "capped") return `Not all of ${what} is shown${left}`;
  if (control.action === "fold") return `Hide ${what} (${plural(control.count, "object", "objects")})${left}`;
  return `Show only ${what}${control.count > 0 ? ` (${plural(control.count, "object", "objects")} hidden)` : ""}`;
};

/** One side of a tile: "+" / "−" / "…" for its parents (left) or its children (right), level with the header. */
const SideButton = ({
  side,
  control,
  busy,
  onClick,
}: {
  side: "left" | "right";
  control: NonNullable<SideControl>;
  busy: boolean;
  onClick: () => void;
}) => (
  <UnfoldButton
    control={control}
    busy={busy}
    label={sideLabel(side, control)}
    onClick={onClick}
    style={{ top: HEADER_CENTRE }}
    className={cn("-translate-y-1/2", side === "left" ? "-left-2.5" : "-right-2.5")}
  />
);

/**
 * Open the object's own page from its tile, in a new tab or beside this
 * page: the same two tab actions its menu has, one click away. Nothing for a
 * kind with no page of its own.
 */
const OpenButtons = ({ node, visible }: { node: LineageNodeData; visible: boolean }) => {
  const { open, openBeside } = useTabActions();
  const identifier = IDENTIFIER_BY_KIND[node.kind];
  const target = identifier ? structureTabTarget({ identifier, id: node.id, label: node.name || undefined }) : null;
  if (!target) return null;

  const button = (label: string, Icon: LucideIcon, run: () => void) => (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={label}
          onClick={(event) => {
            // Not a click on the tile: it neither selects nor unfolds.
            event.stopPropagation();
            run();
          }}
          className="nodrag nopan flex h-6 w-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-accent-foreground"
        >
          <Icon className="h-3.5 w-3.5" />
        </button>
      </TooltipTrigger>
      <TooltipContent className="border bg-popover text-popover-foreground">{label}</TooltipContent>
    </Tooltip>
  );

  return (
    <div
      className={cn(
        "flex shrink-0 items-center transition-opacity",
        visible ? "opacity-100" : "opacity-0 focus-within:opacity-100 group-hover/tile:opacity-100",
      )}
    >
      {button("Open in new tab", PanelLeftOpen, () => open(target.to, { label: target.label, evict: true }))}
      {button("Open to the side", Columns2, () => openBeside(target.to, { label: target.label, evict: true }))}
    </div>
  );
};

const formatDate = (value: unknown) => {
  if (!value) return undefined;
  const date = new Date(value as string);
  return Number.isNaN(date.getTime()) ? undefined : date.toLocaleDateString();
};

/** An array dataset's axes as its schematic draws them; undefined where a size is unknown (or it is no array). */
export const schematicAxesOf = (node: LineageNodeData): SchematicAxis[] | undefined =>
  node.axes.length > 0 && node.axes.every((axis) => axis.size != null)
    ? node.axes.map((axis) => ({ name: axis.name, size: axis.size!, chunk: axis.chunk }))
    : undefined;

/** The band between header and lenses: the schematic, for an array dataset whose shape is known. */
export const bandOf = (node: LineageNodeData) => (schematicAxesOf(node) ? SCHEMATIC_HEIGHT : 0);

/** How tall a data node draws, for React Flow and the layout alike. */
export const heightOf = (node: LineageNodeData) =>
  dataNodeHeight(node.lenses.length, node.lensCount > node.lenses.length, bandOf(node));

const product = (values: readonly number[]) => values.reduce((total, value) => total * value, 1);

/**
 * What dask's table beside the picture says, in one line: dtype, bytes,
 * chunk count, levels. The per-axis table is behind a hover.
 */
const SchematicFacts = ({ node, axes }: { node: LineageNodeData; axes: SchematicAxis[] }) => {
  const width = dtypeBytes(node.dtype);
  const bytes = width === undefined ? undefined : product(axes.map((axis) => axis.size)) * width;
  const chunks = chunkCount(axes);
  const facts = [
    node.dtype,
    bytes === undefined ? undefined : formatBytes(bytes),
    chunks === undefined ? undefined : `${chunks} ${chunks === 1 ? "chunk" : "chunks"}`,
    node.levels > 1 ? `${node.levels} levels` : undefined,
  ].filter(Boolean);

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div
          className="flex items-center justify-center truncate px-3 font-mono text-[10px] text-muted-foreground"
          style={{ height: SCHEMATIC_CAPTION_HEIGHT }}
        >
          {facts.join(" · ") || axes.map((axis) => axis.size).join(" × ")}
        </div>
      </TooltipTrigger>
      <TooltipContent className="border bg-popover text-popover-foreground">
        <table className="font-mono text-[11px]">
          <thead className="text-muted-foreground">
            <tr>
              <th className="pr-3 text-left font-normal">Axis</th>
              <th className="pr-3 text-right font-normal">Size</th>
              <th className="text-right font-normal">Chunk</th>
            </tr>
          </thead>
          <tbody>
            {node.axes.map((axis) => (
              <tr key={axis.name}>
                <td className="pr-3">
                  {axis.name} <span className="text-muted-foreground">{axis.type.toLowerCase()}</span>
                </td>
                <td className="pr-3 text-right">{axis.size ?? "?"}</td>
                <td className="text-right">{axis.chunk ?? "?"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TooltipContent>
    </Tooltip>
  );
};

/** On the tile's top edge: a person judged it, or something it was made from. */
const JudgedBadge = ({ node }: { node: LineageNodeData }) => {
  const judged = node.origin === Origin.Judged;
  if (!judged && !node.restsOnJudged) return null;
  return (
    <span
      className={cn(
        "pointer-events-none absolute -top-2 right-2 inline-flex items-center gap-1 rounded-full border px-1.5 py-px text-[9px] font-semibold uppercase tracking-wide shadow-sm",
        judged ? "border-foreground bg-foreground text-background" : "border-border bg-muted text-muted-foreground",
      )}
    >
      <UserRound className="h-2.5 w-2.5" aria-hidden />
      {judged ? "Judged" : "Rests on judged"}
    </span>
  );
};

/**
 * One container or file: a header, then every lens as a row. A lens is the
 * port its data is used through, so each row is its own handle and every edge
 * computed from that lens leaves from that row; and each row is the lens'
 * structure, so right-clicking it offers what can run on that lens.
 *
 * Clicking the tile unfolds it both ways, or folds it back (the canvas does
 * that); the "+" / "−" on either side of the header does it one way only.
 * Its page opens from the header, in a new tab or to the side.
 */
export const DataNode = memo(({ data }: NodeProps<DataNodeType>) => {
  const { node, isRoot, selected, expanding, up, down, onSide } = data;
  const Icon = KIND_ICON[node.kind];
  const SmartObject = SMART_BY_KIND[node.kind];
  const LensSmart = lensSmart(LENS_TYPENAME[node.kind]);
  const hidden = node.lensCount - node.lenses.length;
  const axes = useMemo(() => schematicAxesOf(node), [node]);
  // The lens under the pointer, drawn inside the array it selects from.
  const [hovered, setHovered] = useState<string | null>(null);
  const highlight = useMemo(() => {
    const lens = hovered ? node.lenses.find((candidate) => candidate.id === hovered) : undefined;
    // The whole lens is the whole array: filling all of it would only hide the chunk grid.
    return axes && lens && !lens.whole ? sliceIntervals(axes, lens.slices) : undefined;
  }, [axes, hovered, node.lenses]);

  const header = (
    <div className="flex items-center gap-2 px-3" style={{ height: DATA_NODE_SIZE.height }}>
      <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-medium">{node.name || "Unnamed"}</span>
        <span className="truncate text-[10px] uppercase tracking-wide text-muted-foreground">
          {[KIND_LABEL[node.kind], formatDate(node.createdAt)].filter(Boolean).join(" · ")}
        </span>
      </div>
      <OpenButtons node={node} visible={selected} />
    </div>
  );

  return (
    <div
      className={cn(
        "group/tile relative rounded-md border bg-card text-card-foreground shadow-sm",
        isRoot && "ring-2 ring-primary ring-offset-2 ring-offset-background",
        selected && "border-primary",
      )}
      style={{ width: DATA_NODE_SIZE.width, height: heightOf(node) }}
    >
      <Handle type="target" position={Position.Left} style={{ top: HEADER_CENTRE }} className={HIDDEN_HANDLE} isConnectable={false} />
      {/* A file has no lens: its edges leave from the tile. */}
      <Handle id={OUT_HANDLE} type="source" position={Position.Right} style={{ top: HEADER_CENTRE }} className={HIDDEN_HANDLE} isConnectable={false} />

      {SmartObject ? <SmartObject.Smart object={{ id: node.id }}>{header}</SmartObject.Smart> : header}

      {/* A derived path's step matched it (`derivedLineage`): which, on the tile's edge. */}
      {node.steps.length > 0 && (
        <span className="pointer-events-none absolute -top-2 left-2 rounded-full bg-primary px-1.5 py-px text-[9px] font-semibold uppercase tracking-wide text-primary-foreground shadow-sm">
          {node.steps.length === 1 ? `Step ${node.steps[0]}` : `Steps ${node.steps.join(", ")}`}
        </span>
      )}

      <JudgedBadge node={node} />

      {axes && (
        <div className="border-t" style={{ height: SCHEMATIC_HEIGHT }}>
          {/* Inside the tile's 1px border. */}
          <ArraySchematic axes={axes} width={DATA_NODE_SIZE.width - 2} height={SCHEMATIC_DRAWING_HEIGHT} highlight={highlight} />
          <SchematicFacts node={node} axes={axes} />
        </div>
      )}

      {node.lenses.length > 0 && (
        <div className="flex flex-col rounded-b-md bg-muted/30" style={{ paddingBottom: LENS_ROWS_PADDING }}>
          {node.lenses.map((lens) => (
            <div
              key={lens.id}
              className="relative"
              style={{ height: LENS_ROW_HEIGHT }}
              onMouseEnter={() => setHovered(lens.id)}
              onMouseLeave={() => setHovered((current) => (current === lens.id ? null : current))}
            >
              <LensSmart.Smart object={{ id: lens.id }} className="h-full">
                <div className="flex h-full items-center gap-2 px-3 text-xs hover:bg-accent/50">
                  <Aperture className="h-3 w-3 shrink-0 text-muted-foreground" />
                  <span className={cn("min-w-0 flex-1 truncate", lens.whole && "font-medium")}>{lens.label}</span>
                  {lens.shape && (
                    <span className="shrink-0 font-mono text-[10px] text-muted-foreground">{lens.shape.join("×")}</span>
                  )}
                </div>
              </LensSmart.Smart>
              <Handle
                id={lensHandle(lens.id)}
                type="source"
                position={Position.Right}
                // Centred on its row (React Flow's default `top: 50%`, of the row):
                // the same y `lensRowCentre` gives the layout for this port.
                className="!right-0 !h-1.5 !w-1.5 !min-h-0 !min-w-0 !border-0 !bg-muted-foreground/60"
                isConnectable={false}
              />
            </div>
          ))}
          {hidden > 0 && (
            <div className="flex items-center px-3 text-[10px] text-muted-foreground" style={{ height: LENS_ROW_HEIGHT }}>
              +{hidden} more {hidden === 1 ? "lens" : "lenses"}
            </div>
          )}
        </div>
      )}

      {up && (
        <SideButton
          side="left"
          control={up}
          busy={expanding === "up" || expanding === "both"}
          onClick={() => onSide(node.key, "up")}
        />
      )}
      {down && (
        <SideButton
          side="right"
          control={down}
          busy={expanding === "down" || expanding === "both"}
          onClick={() => onSide(node.key, "down")}
        />
      )}
    </div>
  );
});

/**
 * The task that made something: what ran, where it stands and on which agent,
 * shown by rekuest through the host's display slot. Without rekuest it is the
 * function its provenance token named, else a plain "Task".
 */
export const TaskNode = memo(({ data }: NodeProps<TaskNodeType>) => (
  <div
    style={TASK_NODE_SIZE}
    className={cn(
      "flex items-center gap-2 overflow-hidden rounded-full border border-dashed bg-muted/60 px-3 text-xs",
      data.selected && "border-solid border-primary",
    )}
  >
    <Handle type="target" position={Position.Left} className={HIDDEN_HANDLE} isConnectable={false} />
    <Cog className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
    <div className="min-w-0 flex-1 overflow-hidden whitespace-nowrap">
      <StructureDisplay
        identifier="@rekuest/task"
        id={data.taskId}
        variant="inline"
        small
        fallback={<span className="text-muted-foreground">{data.actionName ?? "Task"}</span>}
      />
    </div>
    <Handle type="source" position={Position.Right} className={HIDDEN_HANDLE} isConnectable={false} />
  </div>
));

/**
 * Parent to child. Dashed where no geometry survived the step (UNMAPPABLE):
 * the data came from there, but cannot be placed through it. A person on it
 * where a person made the step.
 */
export const LineageEdge = memo(
  ({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, markerEnd, data }: EdgeProps<LineageEdgeType>) => {
    const [path, labelX, labelY] = getBezierPath({
      sourceX,
      sourceY,
      sourcePosition,
      targetX,
      targetY,
      targetPosition,
    });
    return (
      <>
        <BaseEdge
          id={id}
          path={path}
          markerEnd={markerEnd}
          style={{
            stroke: "currentColor",
            strokeWidth: 1.5,
            strokeDasharray: data?.unmappable ? "5 4" : undefined,
          }}
        />
        {(data?.label || data?.judged) && (
          <EdgeLabelRenderer>
            <div
              style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}
              className="pointer-events-none absolute inline-flex items-center gap-1 rounded bg-background px-1 text-[10px] text-muted-foreground"
            >
              {data.judged && <UserRound className="h-3 w-3" aria-label="judged by a person" />}
              {data.label}
            </div>
          </EdgeLabelRenderer>
        )}
      </>
    );
  },
);

export const nodeTypes = { data: DataNode, task: TaskNode };
export const edgeTypes = { lineage: LineageEdge };

export type FlowNodeType = DataNodeType | TaskNodeType;
