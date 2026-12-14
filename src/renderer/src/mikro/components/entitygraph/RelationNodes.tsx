import { cn } from "@/core/util/utils";
import type { Node, NodeProps } from "@xyflow/react";
import { Database, Loader2, Lock } from "lucide-react";
import { memo } from "react";
import NodeHandles from "../coordinates/NodeHandles";
import { KindTile } from "../entity/kindIcons";
import { type GraphNode, moreText } from "./entityGraph";
import type { PicNode } from "./pictures";
import { CIRCLE, FOOTPRINT } from "./relationsLayout";

export type CircleData = {
  pic: PicNode;
  selected: boolean;
  unfolded: boolean;
  loading: boolean;
  /** On the start's chain of wholes: drawn in the primary colour. */
  onSpine: boolean;
  /** Off that chain, when there is one: quieter, full again on hover. */
  quiet: boolean;
};
export type CircleType = Node<CircleData, "circle">;

/** "+" (more around it: click to unfold), "−" (unfolded: click to fold), or a spinner, on the circle's rim. */
const Corner = ({ node, unfolded, loading }: { node: GraphNode; unfolded: boolean; loading: boolean }) =>
  loading || node.hasMore || unfolded ? (
    <span
      className="absolute right-1 top-1 flex size-5 items-center justify-center rounded-full border bg-background text-[11px] leading-none text-muted-foreground shadow-sm"
      title={unfolded ? "Click to fold what it brought in" : `Not drawn yet: ${moreText(node) ?? "more around it"}. Click to unfold`}
    >
      {loading ? <Loader2 className="size-3 animate-spin" /> : unfolded ? "−" : "+"}
    </span>
  ) : null;

const DataCount = ({ count }: { count: number }) =>
  count > 0 ? (
    <span
      className="absolute bottom-1 right-1 flex items-center gap-0.5 rounded-full border bg-background px-1 text-[9px] tabular-nums text-muted-foreground shadow-sm"
      title={`${count} data about it`}
    >
      <Database className="size-2.5" />
      {count}
    </span>
  ) : null;

/**
 * The footprint the layout was told about, with the circle dead centre, so
 * every line aims at the middle (the handles sit there, `NodeHandles`).
 */
const Footprint = ({ children }: { children: React.ReactNode }) => (
  <>
    <NodeHandles />
    <div style={{ width: FOOTPRINT, height: FOOTPRINT }} className="pointer-events-none relative flex items-center justify-center">
      {children}
    </div>
  </>
);

/**
 * The circle. Always opaque: a line passing behind it must never show
 * through. Off the start's chain it is quieter by its ink, not its fill.
 * The start is tinted with the brand colour mixed INTO the card colour, not
 * laid over it.
 */
const ring = (selected: boolean, onSpine: boolean, root: boolean, quiet: boolean) =>
  cn(
    "group/circle pointer-events-auto relative flex cursor-pointer flex-col items-center justify-center gap-0.5 rounded-full border-2 bg-card px-2.5 text-center text-card-foreground shadow-sm transition-colors",
    selected ? "border-primary" : onSpine ? "border-primary/60" : "border-border hover:border-foreground/30",
    root && "border-primary bg-[color-mix(in_oklab,var(--primary)_14%,var(--card))] ring-4 ring-primary/30",
    quiet && !selected && "text-card-foreground/60 hover:text-card-foreground",
  );

/** A thing: its kind's symbol, its name and its kind, inside one circle; the start ringed. */
const Thing = ({ pic, selected, unfolded, loading, onSpine, quiet }: CircleData & { pic: Extract<PicNode, { type: "thing" }> }) => (
  <Footprint>
    <div style={{ width: CIRCLE, height: CIRCLE }} className={ring(selected, onSpine, pic.root, quiet)} title={pic.node.name}>
      {pic.node.entityKind && <KindTile kind={pic.node.entityKind} size="sm" />}
      <span className={cn("line-clamp-2 max-w-full break-words text-[10px] font-semibold leading-tight", pic.node.coded && "font-mono")}>
        {pic.node.coded && <Lock className="mr-0.5 inline size-2.5 text-muted-foreground" aria-label="Coded: you are blind to it" />}
        {pic.node.name || "Unnamed"}
      </span>
      <span className="max-w-full truncate text-[9px] leading-none text-muted-foreground">{pic.node.entityKind?.label ?? "Entity"}</span>
      <Corner node={pic.node} unfolded={unfolded} loading={loading} />
      <DataCount count={pic.data} />
    </div>
  </Footprint>
);

/** Parts of one kind of one whole, as a stack of circles: how many, of what; click to draw each. */
const Group = ({ pic, selected, quiet }: CircleData & { pic: Extract<PicNode, { type: "group" }> }) => {
  const first = pic.members[0]!;
  return (
    <Footprint>
      {/* Two circles peeking out behind the front one, as opaque as it. */}
      <span style={{ width: CIRCLE, height: CIRCLE }} className="absolute translate-x-2 -translate-y-1 rounded-full border border-border bg-card" />
      <span style={{ width: CIRCLE, height: CIRCLE }} className="absolute translate-x-1 -translate-y-0.5 rounded-full border border-border bg-card" />
      <div style={{ width: CIRCLE, height: CIRCLE }} className={ring(selected, false, false, quiet)} title={pic.members.map((m) => m.name).join(", ")}>
        {first.entityKind && <KindTile kind={first.entityKind} size="sm" />}
        <span className="text-[11px] font-semibold leading-tight tabular-nums">{pic.members.length} ×</span>
        <span className="max-w-full truncate text-[9px] leading-none text-muted-foreground">{first.entityKind?.label ?? "thing"}</span>
        <DataCount count={pic.data} />
      </div>
    </Footprint>
  );
};

export const RelationCircle = memo(({ data }: NodeProps<CircleType>) => {
  switch (data.pic.type) {
    case "thing":
      return <Thing {...data} pic={data.pic} />;
    case "group":
      return <Group {...data} pic={data.pic} />;
  }
});
RelationCircle.displayName = "RelationCircle";

export const circleNodeTypes = { circle: RelationCircle };
