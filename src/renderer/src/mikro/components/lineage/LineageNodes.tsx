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
import { Tooltip, TooltipContent, TooltipTrigger } from "@/core/ui/tooltip";
import { cn } from "@/core/util/utils";
import { LineageNodeKind, Origin } from "@/mikro/api/graphql";
import { dtypeBytes, formatBytes } from "@/mikro/specs";
import {
  BaseEdge,
  Edge,
  EdgeProps,
  getBezierPath,
  Handle,
  Node,
  NodeProps,
  Position,
  useInternalNode,
} from "@xyflow/react";
import {
  Aperture,
  Box,
  Boxes,
  CornerDownRight,
  Equal,
  FileInput,
  FileOutput,
  FileText,
  Grid3x3,
  LucideIcon,
  Merge,
  Replace,
  Ruler,
  Scissors,
  Sigma,
  SlidersHorizontal,
  Network,
  PenTool,
  Shapes,
  Spline,
  Table2,
  Tags,
  Timer,
  UserRound,
  Workflow,
} from "lucide-react";
import { Fragment, memo, type ReactNode, useMemo, useState } from "react";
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
  LABEL_LINE_Y,
  LABEL_SIZE,
  pathThrough,
} from "./layout";
import { plural, UnfoldButton } from "../explore/UnfoldButton";
import { SideControl } from "./lineageExplore";
import {
  Direction,
  Expansion,
  KIND_LABEL,
  LENS_TYPENAME,
  lensHandle,
  LineageNodeData,
  OUT_HANDLE,
  titleOf,
} from "./lineageGraph";
import { type Bundle, describeBundle, type Grouping } from "./lineageBundles";
import { STEP_TYPES, type LineageStep, type StepTypeId } from "./lineageSteps";
import { detailsHeight, ScenePicture, TileDetails } from "./TileDetails";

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
  [LineageNodeKind.Level]: Box,
  [LineageNodeKind.Anchor]: Tags,
  [LineageNodeKind.Instrument]: Aperture,
  [LineageNodeKind.Recording]: Timer,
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
    /** Make it the root of the picture (a new graph). */
    onRecenter: (kind: LineageNodeKind, id: string) => void;
  },
  "data"
>;

export type LabelNodeType = Node<
  {
    bundle: Bundle;
    by: Grouping | null;
    /** Its group's colour; none ungrouped, or past the last colour. */
    color?: string;
    selected: boolean;
    dimmed: boolean;
    /** Selected, what it unfolds under its word (`StepDetails`). */
    detail?: ReactNode;
  },
  "label"
>;

export type LineageEdgeType = Edge<
  {
    step: LineageStep;
    /** The label node it runs through. */
    via: string;
    group: string | null;
    color?: string;
    /** Selected, or its label pointed at. */
    strong: boolean;
    dimmed: boolean;
  },
  "lineage"
>;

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

/**
 * The band between header and lenses: the picture of the scene its data opens
 * in, where it has one, and for an array dataset whose shape is known a line
 * of facts below. With no picture, unfolding it draws the schematic instead.
 */
export const bandOf = (node: LineageNodeData, unfolded = false) => {
  const array = !!schematicAxesOf(node);
  return (node.snapshot || (array && unfolded) ? SCHEMATIC_DRAWING_HEIGHT : 0) + (array ? SCHEMATIC_CAPTION_HEIGHT : 0);
};

/** How tall a data node draws, for React Flow and the layout alike; `unfolded`, with its details below. */
export const heightOf = (node: LineageNodeData, unfolded = false) =>
  dataNodeHeight(node.lenses.length, node.lensCount > node.lenses.length, bandOf(node, unfolded)) +
  (unfolded ? detailsHeight(node) : 0);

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
  const { node, isRoot, selected, expanding, up, down, onSide, onRecenter } = data;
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
        <span className="truncate text-sm font-medium" title={node.name}>{titleOf(node) || "Unnamed"}</span>
        <span className="truncate text-[10px] uppercase tracking-wide text-muted-foreground">
          {[KIND_LABEL[node.kind], formatDate(node.createdAt)].filter(Boolean).join(" · ")}
        </span>
      </div>
    </div>
  );

  return (
    <div
      className={cn(
        "group/tile relative rounded-md border bg-card text-card-foreground shadow-sm",
        isRoot && "ring-2 ring-primary ring-offset-2 ring-offset-background",
        selected && "border-primary",
      )}
      style={{ width: DATA_NODE_SIZE.width, height: heightOf(node, selected) }}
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

      {(axes || node.snapshot) && (
        <div className="relative border-t" style={{ height: bandOf(node, selected) }}>
          {/* The schematic lies under the picture, and shows until that is loaded. Inside the tile's 1px border. */}
          {(node.snapshot || selected) && (
            <div style={{ height: SCHEMATIC_DRAWING_HEIGHT }}>
              {axes && <ArraySchematic axes={axes} width={DATA_NODE_SIZE.width - 2} height={SCHEMATIC_DRAWING_HEIGHT} highlight={highlight} />}
              {node.snapshot && <ScenePicture snapshot={node.snapshot} height={SCHEMATIC_DRAWING_HEIGHT} />}
            </div>
          )}
          {axes && <SchematicFacts node={node} axes={axes} />}
        </div>
      )}

      {node.lenses.length > 0 && (
        <div className={cn("flex flex-col bg-muted/30", !selected && "rounded-b-md")} style={{ paddingBottom: LENS_ROWS_PADDING }}>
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

      {selected && (
        <TileDetails
          node={node}
          objectButton={SmartObject && <SmartObject.ObjectButton object={{ id: node.id }} />}
          onRecenter={isRoot ? undefined : () => onRecenter(node.kind, node.id)}
        />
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

export const STEP_ICON: Record<StepTypeId, LucideIcon> = {
  imported: FileInput,
  exported: FileOutput,
  refined: Spline,
  converted: Replace,
  split: Scissors,
  merged: Merge,
  "shape-derived": Spline,
  "judged-on": PenTool,
  measured: Ruler,
  labelled: Tags,
  processed: SlidersHorizontal,
  "same-values": Equal,
  judged: UserRound,
  derived: CornerDownRight,
};

/**
 * The groups' colours, as variables on the canvas: a fixed order that stays
 * apart for colour-blind readers, stepped for either theme. Never the only
 * sign of a group: its bundles and the legend name it too.
 */
export const GROUP_COLOR_VARS = cn(
  "[--group-0:#257de0] [--group-1:#f47230] [--group-2:#00b894] [--group-3:#f2a600]",
  "[--group-4:#ee7fac] [--group-5:#008a17] [--group-6:#6a4ce2] [--group-7:#ec4647]",
  "dark:[--group-0:#338ced] dark:[--group-1:#e76624] dark:[--group-2:#00a888] dark:[--group-3:#d28e05]",
  "dark:[--group-4:#e24d8b] dark:[--group-5:#0aac23] dark:[--group-6:#9887ef] dark:[--group-7:#eb6263]",
);
export const groupColor = (index: number | null | undefined) => (index == null ? undefined : `var(--group-${index})`);

/** What is not in the group being pointed at steps back. */
export const DIMMED = 0.2;

/**
 * What a line, or a bundle of them, says: the word for what kind of derivation
 * it is, on the line; below, smaller, what did it: the function its task ran,
 * and the app. Only an app below means no task did it (an upload, by hand).
 * Grouped, the word is framed in the group's colour, and what it is grouped by
 * stands out below.
 *
 * A node only so that it has a place the lines run through; the lines
 * themselves are edges (`LineageEdge`).
 */
export const LabelNode = memo(({ data }: NodeProps<LabelNodeType>) => {
  const { bundle, by, color, selected, dimmed, detail } = data;
  const said = describeBundle(bundle);
  const Icon = said.type ? STEP_ICON[said.type] : Workflow;
  const strong = (grouping: Grouping) => (by === grouping && bundle.group ? "font-medium text-foreground" : undefined);

  const did: ReactNode[] = [];
  if (said.fn) did.push(<span key="fn" className={strong("function") ?? strong("task")}>{said.fn}</span>);
  else if (said.taskId)
    // A task that named no function: rekuest's own line for it.
    did.push(<StructureDisplay key="fn" identifier="@rekuest/task" id={said.taskId} variant="inline" small fallback="Task" />);
  if (said.app) did.push(<span key="app" className={strong("app")}>{said.app}</span>);
  if (by === "person" && said.person)
    did.push(<StructureDisplay key="person" identifier="@lok/user" id={said.person} variant="inline" small fallback={said.person} />);

  return (
    <div style={LABEL_SIZE} className="relative flex flex-col items-center transition-opacity" data-dimmed={dimmed || undefined}>
      <div className="flex max-w-full items-center" style={{ height: 2 * LABEL_LINE_Y }}>
        {/* Opaque even when it steps back: the line runs behind the word, never through it. */}
        <span
          title={said.type ? STEP_TYPES[said.type].means : undefined}
          style={color && !dimmed ? { borderColor: color } : undefined}
          className={cn(
            "pointer-events-auto flex min-w-0 cursor-pointer items-center gap-1 rounded border bg-background px-1.5 text-[11px] font-medium leading-4 text-foreground hover:bg-accent",
            (!color || dimmed) && "border-transparent",
            selected && "ring-1 ring-primary",
          )}
        >
          <span className="flex min-w-0 items-center gap-1" style={{ opacity: dimmed ? DIMMED : undefined }}>
            <Icon className="h-3 w-3 shrink-0 text-muted-foreground" aria-hidden />
            <span className="truncate">{said.title}</span>
            {said.role && <span className={cn("truncate font-normal text-muted-foreground", strong("role"))}>{said.role}</span>}
            {/* The plain "Judged" is a person already. */}
            {said.judged && said.type !== "judged" && <UserRound className="h-3 w-3 shrink-0" aria-label="judged by a person" />}
          </span>
        </span>
      </div>
      {did.length > 0 && (
        <div
          className="max-w-full truncate px-2 text-center text-[10px] leading-4 text-muted-foreground"
          style={{ opacity: dimmed ? DIMMED : undefined }}
        >
          {did.map((part, index) => (
            <Fragment key={index}>
              {index > 0 && " · "}
              {part}
            </Fragment>
          ))}
        </div>
      )}
      {detail && <div className="absolute left-1/2 top-full z-10 mt-1 -translate-x-1/2">{detail}</div>}
    </div>
  );
});

/**
 * A derivation, parent to child, running through its label. Lines of one
 * bundle share the stretch along the label, so they leave and arrive apart but
 * run as one between. Dashed where no geometry survived (UNMAPPABLE): the data
 * came from there, but cannot be placed through it.
 */
export const LineageEdge = memo(({ id, sourceX, sourceY, targetX, targetY, markerEnd, data }: EdgeProps<LineageEdgeType>) => {
  // Where the label is right now: it slides with the tiles, and the line with it.
  const label = useInternalNode(data?.via ?? "")?.internals.positionAbsolute;
  const path = label
    ? pathThrough({ x: sourceX, y: sourceY }, label, { x: targetX, y: targetY })
    : getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition: Position.Right, targetPosition: Position.Left })[0];
  return (
    <BaseEdge
      id={id}
      path={path}
      markerEnd={markerEnd}
      style={{
        stroke: data?.color ?? "currentColor",
        strokeWidth: data?.strong ? 3 : data?.color ? 2 : 1.5,
        strokeDasharray: data?.step.unmappable ? "5 4" : undefined,
        opacity: data?.dimmed ? DIMMED : undefined,
        cursor: "pointer",
      }}
    />
  );
});

export const nodeTypes = { data: DataNode, label: LabelNode };
export const edgeTypes = { lineage: LineageEdge };

export type FlowNodeType = DataNodeType | LabelNodeType;
