import { cn } from "@/core/util/utils";
import { Handle, type Node, type NodeProps, Position, useUpdateNodeInternals } from "@xyflow/react";
import { Database, FlaskConical, Loader2, Lock, ScanLine } from "lucide-react";
import { memo, useEffect } from "react";
import { KindTile } from "../entity/kindIcons";
import { ProtocolSymbol } from "../entity/KindSymbol";
import type { Glyph } from "../entity/reagentIcons";
import { PROTOCOL_TEMPLATES } from "../protocol/templates";
import { type GraphNode, moreText } from "./entityGraph";
import { type Lane, type Port, portKey, type Row, type Step, type StepShape } from "./lineageLanes";

/** The grid the lanes are drawn on: a column per lane, a row per moment; a thing's head sits half a row from its step. */
export const LANE = { width: 172, tile: 148, head: 28, step: 44, row: 112, gutter: 120, port: 76 };

/** A step is as wide as its widest row of ports. */
export const stepWidth = (step: Pick<Step, "ins" | "outs">) => Math.max(LANE.tile + 16, Math.max(step.ins.length, step.outs.length) * LANE.port + 16);

/** A colour per kind of event, in the order they first happen; past eight they come round again. */
export const EVENT_COLORS = ["#3b82f6", "#f59e0b", "#10b981", "#ef4444", "#8b5cf6", "#ec4899", "#14b8a6", "#84cc16"];

/**
 * A step's symbol when its protocol has none of its own (`Protocol.symbol`): the protocol
 * template of its shape (a syringe to alter, scissors to transform…), a scan for a measurement.
 */
export const SHAPE_ICON: Record<StepShape, Glyph> = {
  ...(Object.fromEntries(PROTOCOL_TEMPLATES.map((template) => [template.id, template.icon])) as Record<Exclude<StepShape, "measure">, Glyph>),
  measure: ScanLine,
};
const SHAPE_WORD: Record<StepShape, string> = {
  alter: "Altered: what went in carried on",
  transform: "Transformed: something became something else",
  combine: "Combined: several became one",
  create: "Created: something new appeared",
  end: "Ended: used up, nothing after",
  measure: "Measured",
};

type Lit = { selected: boolean; unfolded: boolean; loading: boolean; onSpine: boolean; quiet: boolean };
export type HeadData = Lit & { lane: Lane };
/** `onPort`: open or fold a role; `openPorts` and `loadingPort` by `portKey`. */
export type StepData = Lit & { step: Step; color: string; onPort: (port: Port) => void; openPorts: ReadonlySet<string>; loadingPort: string | null };
/** `span`: how far right its guide line runs, across every lane. */
export type TickData = { row: Row; span: number };
export type LaneNode = Node<HeadData, "head"> | Node<StepData, "step"> | Node<TickData, "tick">;

const handle = "!h-1.5 !w-1.5 !min-w-0 !border-0 !bg-transparent";

/** "+" (more around it: click to unfold), "−" (unfolded: click to fold), or a spinner. */
const Corner = ({ node, unfolded, loading }: { node: GraphNode; unfolded: boolean; loading: boolean }) =>
  loading || node.hasMore || unfolded ? (
    <span
      className="absolute -right-1.5 -top-1.5 z-10 flex size-4 items-center justify-center rounded-full border bg-background text-[10px] leading-none text-muted-foreground"
      title={unfolded ? "Click to fold what it brought in" : `Not drawn yet: ${moreText(node) ?? "more around it"}. Click to unfold`}
    >
      {loading ? <Loader2 className="size-2.5 animate-spin" /> : unfolded ? "−" : "+"}
    </span>
  ) : null;

const Badge = ({ icon: Icon, count, title }: { icon: typeof Database; count: number; title: string }) => (
  <span className="flex shrink-0 items-center gap-0.5 rounded bg-muted px-1 text-[10px] tabular-nums text-muted-foreground" title={title}>
    <Icon className="size-2.5" />
    {count}
  </span>
);

/** Where a lane begins: the thing (or the stack of them) on one line, its kind as its picture; the start ringed. */
const Head = memo(({ data }: NodeProps<Node<HeadData, "head">>) => {
  const { lane, selected, unfolded, loading, onSpine, quiet } = data;
  const first = lane.things[0]!;
  const stack = lane.things.length > 1;
  const kind = first.entityKind?.label ?? "Entity";
  return (
    <div style={{ width: LANE.tile, height: LANE.head }} className={cn("relative cursor-pointer transition-opacity", quiet && "opacity-50 hover:opacity-100")}>
      <Handle id="t" type="target" position={Position.Top} className={handle} />
      <Handle id="b" type="source" position={Position.Bottom} className={handle} />
      {stack && <span className="absolute inset-x-1.5 -bottom-1 top-1 rounded-md border border-border bg-card/70" />}
      <div
        className={cn(
          "relative flex h-full items-center gap-1.5 rounded-md border bg-card pl-1 pr-1.5 text-card-foreground shadow-sm transition-colors",
          selected ? "border-primary" : onSpine ? "border-primary/60" : "border-border hover:border-foreground/30",
          lane.root && "border-primary bg-primary/10 ring-2 ring-primary/40",
        )}
        title={stack ? `${kind}: ${lane.things.map((thing) => thing.name).join(", ")}` : `${first.name || "Unnamed"} (${kind})`}
      >
        {first.entityKind && <KindTile kind={first.entityKind} size="sm" className="scale-[0.8]" />}
        {!stack && first.coded && <Lock className="size-3 shrink-0 text-muted-foreground" aria-label="Coded: you are blind to it" />}
        <span className={cn("min-w-0 flex-1 truncate text-[11px] font-medium", !stack && first.coded && "font-mono")}>
          {stack ? `${lane.things.length} × ${kind}` : first.name || "Unnamed"}
        </span>
        {lane.data.length > 0 && <Badge icon={Database} count={lane.data.length} title={`${lane.data.length} data about it`} />}
        {!stack && <Corner node={first} unfolded={unfolded} loading={loading} />}
      </div>
    </div>
  );
});
Head.displayName = "Head";

/**
 * A role on a step's edge: its name, where lines arrive or leave, a count when
 * several share it; and the way on from it: "+N" for what waits on it (or "+"
 * when the step may hold more), back from a top port, forth from a bottom one;
 * "−" folds it again.
 */
const PortPill = ({ port, color, open, loading, more, onPort }: { port: Port; color: string; open: boolean; loading: boolean; more: boolean; onPort: (port: Port) => void }) => {
  const drawn = port.things.length - port.hidden.length;
  const way = port.side === "in" ? "back" : "on";
  const button = loading ? null : open ? "−" : port.hidden.length ? `+${port.hidden.length}` : more ? "+" : null;
  return (
    <span
      className="relative flex h-4 min-w-0 max-w-[88px] items-center gap-0.5 rounded-full border bg-background pl-1 text-[9px] leading-none text-foreground"
      style={{ borderColor: color, paddingRight: button || loading ? 0 : 4 }}
      title={`${port.role}: ${port.things.map((thing) => thing.name || "Unnamed").join(", ")}`}
    >
      <span className="truncate">{port.role}</span>
      {drawn > 1 && <span className="shrink-0 tabular-nums text-muted-foreground">{drawn}</span>}
      {loading && <Loader2 className="mx-0.5 size-2.5 shrink-0 animate-spin text-muted-foreground" />}
      {button && (
        <button
          type="button"
          className="nodrag nopan ml-0.5 flex h-full shrink-0 items-center rounded-r-full border-l px-1 tabular-nums text-muted-foreground hover:bg-muted hover:text-foreground"
          style={{ borderColor: color }}
          title={
            open
              ? "Fold what this role brought in"
              : port.hidden.length
                ? `${port.hidden.map((thing) => thing.name).join(", ")}: click to follow ${port.hidden.length === 1 ? "it" : "them"} ${way}`
                : `More in this role, maybe: click to follow it ${way}`
          }
          onClick={(event) => {
            event.stopPropagation();
            onPort(port);
          }}
        >
          {button}
        </button>
      )}
      <Handle id={port.id} type={port.side === "in" ? "target" : "source"} position={port.side === "in" ? Position.Top : Position.Bottom} className={handle} />
    </span>
  );
};

/**
 * An event: its protocol's own symbol (else its shape's), in the colour of
 * its kind, its name and setup; its roles as ports, what went in along the top, what carried on
 * or came out along the bottom.
 */
const StepTile = memo(({ id, data }: NodeProps<Node<StepData, "step">>) => {
  const { step, color, selected, unfolded, loading, onSpine, quiet, onPort, openPorts, loadingPort } = data;
  const Icon = SHAPE_ICON[step.shape];
  const pill = (port: Port) => {
    const key = portKey(step.id, port);
    return (
      <PortPill
        key={port.id}
        port={port}
        color={color}
        open={openPorts.has(key)}
        loading={loadingPort === key}
        more={step.event.hasMore}
        onPort={onPort}
      />
    );
  };
  const update = useUpdateNodeInternals();
  const ports = [...step.ins, ...step.outs].map((port) => port.id).join(" ");
  // The handles are the ports: when they change, the lines must find them again.
  useEffect(() => update(id), [id, ports, update]);
  return (
    <div
      style={{
        width: stepWidth(step),
        height: LANE.step,
        borderColor: selected ? "var(--primary)" : color,
        backgroundColor: `color-mix(in srgb, ${color} ${onSpine ? 14 : 8}%, var(--card))`,
      }}
      className={cn(
        "relative flex cursor-pointer items-center gap-1.5 rounded-lg border-[1.5px] px-2 text-card-foreground shadow-sm transition-opacity",
        selected && "ring-2 ring-primary/40",
        quiet && "opacity-50 hover:opacity-100",
      )}
    >
      <div className="absolute inset-x-0 -top-2 flex justify-center gap-1 px-2">
        {step.ins.map(pill)}
      </div>
      {step.event.protocol?.symbol ? (
        // The protocol's own symbol, framed in the colour of its kind of event.
        <span
          className="flex size-6 shrink-0 items-center justify-center overflow-hidden rounded-md border-[1.5px] bg-background"
          style={{ borderColor: color }}
          title={`${step.event.protocol.name}: ${SHAPE_WORD[step.shape]}`}
        >
          <ProtocolSymbol protocol={step.event.protocol} className="size-full" />
        </span>
      ) : (
        <span className="flex size-6 shrink-0 items-center justify-center rounded-md text-white" style={{ backgroundColor: color }} title={SHAPE_WORD[step.shape]}>
          <Icon className="size-3.5" />
        </span>
      )}
      <div className="flex min-w-0 flex-1 flex-col leading-tight" title={step.event.setupName ? `${step.event.name} on ${step.event.setupName}` : (step.event.name ?? undefined)}>
        <span className={cn("truncate text-[11px] font-medium", step.event.coded && "font-mono")}>{step.event.name || "Unnamed"}</span>
        {step.event.setupName && <span className="truncate text-[9px] text-muted-foreground">{step.event.setupName}</span>}
      </div>
      {step.used.length > 0 && <Badge icon={FlaskConical} count={step.used.length} title={`Used: ${step.used.map((thing) => thing.name).join(", ")}`} />}
      {step.data.length > 0 && <Badge icon={Database} count={step.data.length} title={`${step.data.length} data acquired`} />}
      <div className="absolute inset-x-0 -bottom-2 flex justify-center gap-1 px-2">
        {step.outs.map(pill)}
      </div>
      <Corner node={step.event} unfolded={unfolded} loading={loading} />
    </div>
  );
});
StepTile.displayName = "StepTile";

/** A moment on the time axis: its date (its time, on the same day as the row above), how long after the row above, and a guide across. */
const Tick = memo(({ data }: NodeProps<Node<TickData, "tick">>) => (
  <div style={{ width: LANE.gutter - 16, height: 32 }} className="pointer-events-none relative flex flex-col items-end justify-center leading-tight">
    <span className="absolute top-1/2 border-t border-dashed border-border" style={{ left: LANE.gutter - 8, width: data.span - LANE.gutter }} />
    {data.row.gap && <span className="text-[10px] text-muted-foreground/70">{data.row.gap}</span>}
    <span className="text-[11px] font-medium tabular-nums text-muted-foreground">{data.row.label}</span>
  </div>
));
Tick.displayName = "Tick";

export const laneNodeTypes = { head: Head, step: StepTile, tick: Tick };
