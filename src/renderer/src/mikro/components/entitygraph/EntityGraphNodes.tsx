import { cn } from "@/core/util/utils";
import { Handle, type Node, type NodeProps, Position } from "@xyflow/react";
import { Database, Loader2, Lock } from "lucide-react";
import { memo, type ReactNode } from "react";
import { KindTile } from "../entity/kindIcons";
import { type GraphNode, moreText } from "./entityGraph";
import type { PicNode } from "./pictures";

/** Each tile's size, as the layout is told. */
export const SIZE = {
  thing: { width: 184, height: 48 },
  group: { width: 184, height: 56 },
};
export const sizeOfPic = (pic: PicNode) => SIZE[pic.type];

export type TileData = {
  pic: PicNode;
  selected: boolean;
  unfolded: boolean;
  loading: boolean;
  /** On the start's own path: drawn in the primary colour. */
  onSpine: boolean;
  /** Beside the path, when there is one: drawn quieter, full again on hover. */
  quiet: boolean;
};
export type TileType = Node<TileData, "tile">;

/** In at the top, out at the bottom: every picture reads downwards. */
const Ends = () => (
  <>
    <Handle type="target" position={Position.Top} className="!h-1 !w-1 !min-w-0 !border-0 !bg-transparent" />
    <Handle type="source" position={Position.Bottom} className="!h-1 !w-1 !min-w-0 !border-0 !bg-transparent" />
  </>
);

/** "+" (more around it: click to unfold), "−" (unfolded: click to fold), or a spinner. */
const Corner = ({ node, unfolded, loading }: { node: GraphNode; unfolded: boolean; loading: boolean }) =>
  loading || node.hasMore || unfolded ? (
    <span
      className="absolute -right-1.5 -top-1.5 flex size-4 items-center justify-center rounded-full border bg-background text-[10px] leading-none text-muted-foreground"
      title={unfolded ? "Click to fold what it brought in" : `Not drawn yet: ${moreText(node) ?? "more around it"}. Click to unfold`}
    >
      {loading ? <Loader2 className="size-2.5 animate-spin" /> : unfolded ? "−" : "+"}
    </span>
  ) : null;

const Name = ({ node, className }: { node: GraphNode; className?: string }) => (
  <span className={cn("flex min-w-0 items-center gap-1 text-xs font-medium", node.coded && "font-mono", className)}>
    {node.coded && <Lock className="size-3 shrink-0 text-muted-foreground" aria-label="Coded: you are blind to it" />}
    <span className="truncate">{node.name || "Unnamed"}</span>
  </span>
);

const Shell = ({
  size,
  selected,
  onSpine,
  quiet,
  className,
  children,
}: {
  size: { width: number; height: number };
  selected: boolean;
  onSpine?: boolean;
  quiet?: boolean;
  className?: string;
  children: ReactNode;
}) => (
  <div
    style={size}
    className={cn(
      "relative flex cursor-pointer items-center gap-2 border bg-card px-2 text-card-foreground shadow-sm transition-[border-color,opacity]",
      selected ? "border-primary" : onSpine ? "border-primary/60" : "border-border hover:border-foreground/30",
      quiet && "opacity-55 hover:opacity-100",
      className,
    )}
  >
    <Ends />
    {children}
  </div>
);

/** A thing: its kind's tile, its name and kind; the start ringed; a count of the data about it (parts view). */
const Thing = ({ pic, selected, unfolded, loading, onSpine, quiet }: TileData & { pic: Extract<PicNode, { type: "thing" }> }) => (
  <Shell
    size={SIZE.thing}
    selected={selected}
    onSpine={onSpine}
    quiet={quiet}
    className={cn("rounded-lg", pic.root && "border-primary bg-primary/10 ring-4 ring-primary/30")}
  >
    {pic.node.entityKind && <KindTile kind={pic.node.entityKind} size="sm" />}
    <div className="flex min-w-0 flex-1 flex-col leading-tight">
      <Name node={pic.node} />
      <span className="truncate text-[10px] text-muted-foreground">{pic.node.entityKind?.label ?? "Entity"}</span>
    </div>
    {pic.data > 0 && (
      <span className="flex shrink-0 items-center gap-0.5 rounded bg-muted px-1 text-[10px] tabular-nums text-muted-foreground" title={`${pic.data} data about it`}>
        <Database className="size-2.5" />
        {pic.data}
      </span>
    )}
    <Corner node={pic.node} unfolded={unfolded} loading={loading} />
  </Shell>
);

/** Siblings of one kind as a stack: how many, which; click to draw each. */
const Group = ({ pic, selected, quiet }: TileData & { pic: Extract<PicNode, { type: "group" }> }) => {
  const first = pic.members[0]!;
  return (
    <div style={SIZE.group} className={cn("relative cursor-pointer transition-opacity", quiet && "opacity-55 hover:opacity-100")}>
      <Ends />
      {/* The stack: two cards peeking out behind the front one. */}
      <span className="absolute inset-x-2 -bottom-1.5 top-2 rounded-lg border border-border bg-card/60" />
      <span className="absolute inset-x-1 -bottom-0.5 top-1 rounded-lg border border-border bg-card/80" />
      <div
        className={cn(
          "relative flex h-[calc(100%-6px)] items-center gap-2 rounded-lg border bg-card px-2 shadow-sm transition-colors",
          selected ? "border-primary" : "border-border hover:border-foreground/30",
        )}
        title={pic.members.map((m) => m.name).join(", ")}
      >
        {first.entityKind && <KindTile kind={first.entityKind} size="sm" />}
        <div className="flex min-w-0 flex-1 flex-col leading-tight">
          <span className="truncate text-xs font-medium">
            {pic.members.length} × {first.entityKind?.label ?? "thing"}
          </span>
          <span className="truncate text-[10px] text-muted-foreground">
            {pic.members
              .slice(0, 3)
              .map((m) => m.name)
              .join(", ")}
            {pic.members.length > 3 && ", …"}
          </span>
        </div>
        {pic.data > 0 && (
          <span className="flex shrink-0 items-center gap-0.5 rounded bg-muted px-1 text-[10px] tabular-nums text-muted-foreground">
            <Database className="size-2.5" />
            {pic.data}
          </span>
        )}
      </div>
    </div>
  );
};

export const GraphTile = memo(({ data }: NodeProps<TileType>) => {
  switch (data.pic.type) {
    case "thing":
      return <Thing {...data} pic={data.pic} />;
    case "group":
      return <Group {...data} pic={data.pic} />;
  }
});
GraphTile.displayName = "GraphTile";

export const nodeTypes = { tile: GraphTile };
