import { MikroAnnotation, MikroArrayDataset, MikroEntity, MikroEvent, MikroProtocol } from "@/core/linkers";
import { Clock, CornerDownRight, MoreHorizontal, PackageMinus, PackagePlus, PenLine, PenTool, Pencil, ScanLine, Syringe } from "lucide-react";
import { useDialog } from "@/core/dialogs/registry";
import { Button } from "@/core/ui/button";
import type React from "react";
import { createContext, Fragment, useContext, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/core/util/utils";
import { Chip, When } from "../knowledge/parts";
import {
  type HistoryEntryFragment,
  type ListEventFragment,
  RoleDirection,
  type StoragePlacementFragment,
  type StructureMarksQuery,
} from "../../api/graphql";
import { placeText } from "../storage/storageFacts";
import { type AttributeChange, attributeChanges, valueText } from "./attributeChanges";

export type { AttributeChange };
/** A shape marking it (a structure's way of being seen), with the measurement under it when known. */
export type Mark = StructureMarksQuery["instanceMentions"][number];
import { formatParameters } from "./entityFacts";
import { ProtocolSymbol } from "./KindSymbol";
import { featureTag } from "./features";
import { eventName } from "./Measurements";
import { MentionSource } from "./MentionSource";
import { relativeDayLabel } from "./relativeDays";
import { openEventEditor, openEventTime } from "./eventEditing";
import { ShapeCard } from "./ShapeOutline";
import { ArrayDatasetDisplay } from "../../displays/ArrayDatasetDisplay";
import { SparseDatasetDisplay } from "../../displays/SparseDatasetDisplay";
import { TableDatasetDisplay } from "../../displays/TableDatasetDisplay";

/** `start` is null when no one knows when it was (a measurement may say so; an event always has a day). */
export type Entry =
  | { kind: "event"; start: string; key: string; entries: HistoryEntryFragment[] }
  | { kind: "measurement"; start: string | null; key: string; measurement: ListEventFragment }
  | { kind: "marked"; start: string; key: string; mark: Mark }
  | { kind: "change"; start: string; key: string; changed: [string, unknown][] }
  | { kind: "placed"; start: string; key: string; placement: StoragePlacementFragment; moved: boolean }
  | { kind: "removed"; start: string; key: string; placement: StoragePlacementFragment };


/**
 * What the rows' day distances are counted from: null is today, else the day of the row
 * under the pointer (or keyboard focus), so hovering one row reads every other one as
 * "5 d before" / "12 d after" it.
 */
const ReferenceDay = createContext<{ reference: string | null; pick: (start: string | null) => void }>({
  reference: null,
  pick: () => undefined,
});

/** The day, and under it how far it is from today or from the hovered row. */
const DayLabel = ({ start }: { start: string }) => {
  const { reference } = useContext(ReferenceDay);
  const picked = reference === start;
  return (
    <span
      className={cn(
        "block text-[0.65rem] tabular-nums transition-colors",
        // The hovered row is the reference: it says how far it is from today, tinted.
        picked ? "font-medium text-primary" : reference ? "text-foreground/80" : "text-muted-foreground",
      )}
    >
      {relativeDayLabel(start, picked ? null : reference)}
    </span>
  );
};

const ShowDate = createContext(true);
/** Everything was seen in one measurement: cards only, no dates down a rail. */
const Flat = createContext(false);

/** A row's buttons, at its right end: there while it is hovered or holds focus (or its menu is open). */
const HoverTools = ({ children }: { children: React.ReactNode }) => (
  <div
    className={cn(
      "absolute right-1 top-1 flex items-center gap-0.5 rounded-md border border-border/60 bg-background/95 p-0.5 shadow-sm",
      "opacity-0 transition-opacity group-hover/row:opacity-100 focus-within:opacity-100 has-[[data-state=open]]:opacity-100",
    )}
  >
    {children}
  </div>
);

const ToolButton = ({ label, icon: Icon, onClick }: { label: string; icon: typeof Pencil; onClick: () => void }) => (
  <Button variant="ghost" size="icon" className="size-6" title={label} aria-label={label} onClick={onClick}>
    <Icon className="size-3.5" />
  </Button>
);

/** What an event row offers: edit it, move it in time, and its menu (every action on events). */
const EventTools = ({ event, entityId }: { event: ListEventFragment; entityId: string }) => {
  const dialog = useDialog();
  return (
    <>
      <ToolButton label="Edit" icon={Pencil} onClick={() => openEventEditor(dialog, event)} />
      <ToolButton label="Change time" icon={Clock} onClick={() => openEventTime(dialog, event, entityId)} />
      <MikroEvent.ObjectButton object={{ id: event.id }}>
        <Button variant="ghost" size="icon" className="size-6" title="More" aria-label="More">
          <MoreHorizontal className="size-3.5" />
        </Button>
      </MikroEvent.ObjectButton>
    </>
  );
};

/**
 * Whose story a row's stretch of the rail tells: `before` it was made (what it came from,
 * inherited: a dashed rail) or its `own` (solid). The rail turns where it was made.
 */
type Era = "before" | "own";
const RailEra = createContext<Era>("own");

/** The vertical rail through a row: solid for its own story, dashed before, dotted with no day. */
const RailLine = ({ dated, era }: { dated: boolean; era: Era }) =>
  !dated ? (
    <span className="absolute inset-y-0 left-1/2 -translate-x-1/2 border-l-2 border-dotted border-muted-foreground/40" />
  ) : era === "before" ? (
    <span className="absolute inset-y-0 left-1/2 -translate-x-1/2 border-l border-dashed border-muted-foreground/50" />
  ) : (
    <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-border" />
  );

/**
 * One row of the feed: the date (a link to the record itself) with how far it is from today
 * (or from the hovered row) under it, a marker on the rail, the card beside it. Compact (a
 * sidebar) puts the date above the card instead of in a gutter.
 *
 * A row no one knows the day of says UNKNOWN, on a dotted rail, at the start of the feed: it
 * has no distance to anything, and hovering it measures the others from today again.
 */
const Row = ({
  start,
  date,
  marker,
  compact,
  tools,
  children,
}: {
  start: string | null;
  date: (children: React.ReactNode) => React.ReactNode;
  marker: React.ReactNode;
  compact: boolean;
  /** Buttons that show at the row's right end while it is hovered (or focused). */
  tools?: React.ReactNode;
  children: React.ReactNode;
}) => {
  const { pick } = useContext(ReferenceDay);
  // A day says its date once: the next row on the same day leaves the gutter empty.
  const showDate = useContext(ShowDate);
  const when = !showDate ? null : start ? (
    <>
      {date(<When at={start} />)}
      <DayLabel start={start} />
    </>
  ) : (
    date(<span className="text-[0.65rem] font-medium uppercase tracking-wider text-muted-foreground">Unknown</span>)
  );
  const asReference = { onMouseEnter: () => pick(start), onFocus: () => pick(start) };
  const era = useContext(RailEra);
  if (useContext(Flat)) {
    return (
      <li className="group/row relative min-w-0 rounded-lg px-3 py-1.5 transition-colors hover:bg-muted/40">
        {children}
        {tools && <HoverTools>{tools}</HoverTools>}
      </li>
    );
  }
  const rail = (
    <div className="relative flex justify-center">
      <RailLine dated={!!start} era={era} />
      <span className="relative mt-2">{marker}</span>
    </div>
  );
  if (compact) {
    return (
      <li className="relative grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-2 pb-2" {...asReference}>
        {rail}
        <div className="group/row relative min-w-0 pt-1.5 text-sm">
          {when && <div className="text-xs">{when}</div>}
          {children}
          {tools && <HoverTools>{tools}</HoverTools>}
        </div>
      </li>
    );
  }
  return (
    <li className="relative grid grid-cols-[6.5rem_1.75rem_minmax(0,1fr)] gap-x-2" {...asReference}>
      <div className="flex flex-col items-end pt-1.5 text-right">{when}</div>
      {rail}
      <div className="group/row relative min-w-0 rounded-lg px-3 py-1.5 transition-colors hover:bg-muted/40">
        {children}
        {tools && <HoverTools>{tools}</HoverTools>}
      </div>
    </li>
  );
};

/**
 * What else a row knows (its values, who else took part, a note) on ONE muted line, the
 * parts joined with "·"; when that line is cut, "more" opens them one per line. A busy
 * feed stays one header and one line per row, and nothing is lost.
 */
const Details = ({ parts }: { parts: { key: string; node: React.ReactNode }[] }) => {
  const [open, setOpen] = useState(false);
  const [clipped, setClipped] = useState(false);
  const line = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = line.current;
    if (!element || open) return;
    const check = () => setClipped(element.scrollWidth > element.clientWidth + 1);
    check();
    const observer = new ResizeObserver(check);
    observer.observe(element);
    return () => observer.disconnect();
  }, [open, parts.length]);
  if (parts.length === 0) return null;
  const toggle = (
    <button
      type="button"
      className="shrink-0 text-[0.7rem] text-muted-foreground/80 hover:text-foreground"
      onClick={() => setOpen((shown) => !shown)}
    >
      {open ? "less" : "more"}
    </button>
  );
  if (open) {
    return (
      <div className="mt-0.5 flex min-w-0 items-start gap-2 text-xs text-muted-foreground">
        <div className="grid min-w-0 flex-1 gap-0.5">
          {parts.map((part) => (
            <div key={part.key}>{part.node}</div>
          ))}
        </div>
        {toggle}
      </div>
    );
  }
  return (
    <div className="mt-0.5 flex min-w-0 items-baseline gap-2 text-xs text-muted-foreground">
      <div ref={line} className="min-w-0 flex-1 truncate">
        {parts.map((part, index) => (
          <Fragment key={part.key}>
            {index > 0 && <span className="text-muted-foreground/50"> · </span>}
            {part.node}
          </Fragment>
        ))}
      </div>
      {clipped && toggle}
    </div>
  );
};

/** A small mark on the rail for what is not a protocol event nor a measurement. */
const QuietMarker = ({ icon: Icon }: { icon: typeof PenLine }) => (
  <span className="flex h-5 w-5 items-center justify-center rounded-full border border-border/60 bg-background text-muted-foreground">
    <Icon className="h-3 w-3" />
  </span>
);

const plainDate = (children: React.ReactNode) => <span>{children}</span>;

const ChangeItem = ({
  start,
  changed,
  compact,
  trailing,
}: {
  start: string;
  changed: [string, unknown][];
  compact: boolean;
  trailing?: React.ReactNode;
}) => (
  <Row start={start} compact={compact} date={plainDate} marker={<QuietMarker icon={PenLine} />}>
    <div className="text-sm text-muted-foreground">
      Set{" "}
      {changed.map(([key, value], index) => (
        <span key={key}>
          {index > 0 && ", "}
          {key} <span className="text-foreground">{value === null || value === undefined || value === "" ? "to nothing" : valueText(value)}</span>
        </span>
      ))}
      {trailing}
    </div>
  </Row>
);

const PlacementItem = ({
  start,
  placement,
  moved,
  removed,
  compact,
  trailing,
}: {
  start: string;
  placement: StoragePlacementFragment;
  moved?: boolean;
  removed?: boolean;
  compact: boolean;
  trailing?: React.ReactNode;
}) => {
  const note = removed ? placement.removalNote : placement.note;
  return (
    <Row start={start} compact={compact} date={plainDate} marker={<QuietMarker icon={removed ? PackageMinus : PackagePlus} />}>
      <div className="text-sm text-muted-foreground">
        {removed ? "Taken out of " : moved ? "Moved to " : "Put in "}
        <span className="text-foreground">{placeText(placement)}</span>
        {note && <span> · {note}</span>}
        {trailing}
      </div>
    </Row>
  );
};

/**
 * Where the line became something else in a step (the animal's brain came out of the
 * perfusion, the slice out of the sectioning): its own row under the step, a branch off
 * the rail to what it became. Where it became THIS entity, the rail turns solid from here.
 */
const BecameRow = ({
  from,
  to,
  self,
  compact,
  order,
}: {
  from: HistoryEntryFragment[];
  to: HistoryEntryFragment;
  self: boolean;
  compact: boolean;
  order: "newest" | "oldest";
}) => {
  const era = useContext(RailEra);
  const after: Era = self ? "own" : era;
  // Time runs down oldest first, up newest first: the new thing's rail is on that side.
  const [top, bottom] = order === "oldest" ? [era, after] : [after, era];
  return (
    <li
      className={cn(
        "relative grid gap-x-2",
        compact ? "grid-cols-[1.25rem_minmax(0,1fr)]" : "grid-cols-[6.5rem_1.75rem_minmax(0,1fr)]",
      )}
    >
      {!compact && <span />}
      <div className="relative">
        {/* On the step's side the rail is still the step's; on the other, the new thing's. */}
        <span className="absolute inset-x-0 top-0 h-1/2">
          <RailLine dated era={top} />
        </span>
        <span className="absolute inset-x-0 bottom-0 h-1/2">
          <RailLine dated era={bottom} />
        </span>
        {/* The branch: from the rail to what it became. */}
        <span className={cn("absolute left-1/2 top-1/2 h-px w-[calc(50%+0.5rem)]", self ? "bg-primary/60" : "bg-muted-foreground/40")} />
        <span
          className={cn(
            "absolute left-1/2 top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-background",
            self ? "bg-primary" : "bg-muted-foreground/70",
          )}
        />
      </div>
      <div className="group/row relative min-w-0 py-1">
        <HoverTools>
          <MikroEntity.ObjectButton object={{ id: to.entity.id }}>
            <Button variant="ghost" size="icon" className="size-6" title={`What to do with ${to.entity.name}`} aria-label="More">
              <MoreHorizontal className="size-3.5" />
            </Button>
          </MikroEntity.ObjectButton>
        </HoverTools>
        <span
          className={cn(
            "inline-flex max-w-full items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs",
            self ? "border-primary/40 bg-primary/10" : "border-border/70 bg-muted/40",
          )}
          title={from.length > 0 ? `Out of ${from.map((entry) => `${entry.role} ${entry.entity.name}`).join(", ")}` : undefined}
        >
          <span className="text-muted-foreground">became</span>
          <span className="text-muted-foreground">{to.role}</span>
          <MikroEntity.DetailLink object={to.entity} className={cn("truncate font-medium hover:underline", self ? "text-foreground" : "text-foreground/90")}>
            {to.entity.name}
          </MikroEntity.DetailLink>
          {self && <span className="shrink-0 text-[0.65rem] text-primary">this</span>}
        </span>
      </div>
    </li>
  );
};

/** Who in the lineage took part first: what went in or through, before what came out of it. */
const DIRECTION_ORDER: Record<RoleDirection, number> = { [RoleDirection.In]: 0, [RoleDirection.Through]: 1, [RoleDirection.Out]: 2 };

/**
 * One event of the story, once, however many of the entity's line took part in
 * it: the perfusion its mouse went through and its brain came out of is one
 * row. Where the line passes from one thing to the next there, the row says so
 * ("animal F2 demo3-2 → brain Brain of F2 demo3-2"); otherwise the one role,
 * and "via" the thing it reached the entity through. Its marker is the
 * protocol's symbol where it has one.
 */
const EventItem = ({
  entityId,
  entries,
  compact,
  order,
}: {
  entityId: string;
  entries: HistoryEntryFragment[];
  compact: boolean;
  order: "newest" | "oldest";
}) => {
  const { event } = entries[0]!;
  const direction = (entry: HistoryEntryFragment) => event.participants.find((p) => p.id === entry.id)?.direction ?? RoleDirection.Through;
  const line = [...entries].sort((a, b) => DIRECTION_ORDER[direction(a)] - DIRECTION_ORDER[direction(b)]);
  const own = line.some((entry) => entry.entity.id === entityId);
  const inLine = new Set(line.map((entry) => entry.entity.id));
  // An occurrence follows no protocol: nothing declares parameters.
  const parameters = [
    formatParameters(event.parameters, event.protocolVersion?.parameters ?? []),
    ...line.map((entry) => formatParameters(entry.parameters, event.protocolVersion?.roles.find((r) => r.key === entry.role)?.parameters ?? [])),
  ].filter(Boolean);
  const symbol = event.protocol?.symbol ? event.protocol : null;
  const switched = line.length > 1;
  // What came out where the line passes on: each is a "became" row under the step.
  const outs = switched ? line.filter((entry) => direction(entry) === RoleDirection.Out) : [];
  const froms = line.filter((entry) => !outs.includes(entry));
  // Who else took part, one role once: "medium Mounting medium lot DEMO3 · slide Slide 4".
  const others = new Map<string, HistoryEntryFragment["event"]["participants"]>();
  // Its own line only: what shares a role with it there (the other pups of a birth, the
  // other slices cut, the other sections mounted) is a sibling's story, not its own.
  const lineRoles = new Set(line.map((entry) => entry.role));
  for (const other of event.participants) {
    if (inLine.has(other.entity.id) || lineRoles.has(other.role)) continue;
    others.set(other.role, [...(others.get(other.role) ?? []), other]);
  }
  const details = [
    ...parameters.map((text, index) => ({ key: `p${index}`, node: <span>{text}</span> })),
    ...[...others].map(([role, list]) => ({
      key: `r${role}`,
      node: (
        <span>
          {role}{" "}
          {list.map((other, index) => (
            <Fragment key={other.id}>
              {index > 0 && ", "}
              <MikroEntity.DetailLink object={{ id: other.entity.id }} className="text-foreground hover:underline">
                {other.entity.name}
              </MikroEntity.DetailLink>
            </Fragment>
          ))}
        </span>
      ),
    })),
    ...(event.note ? [{ key: "note", node: <span className="italic">{event.note}</span> }] : []),
  ];
  const step = (
      <Row
        start={event.start}
        compact={compact}
        tools={<EventTools event={event} entityId={entityId} />}
        date={(children) => (
          <MikroEvent.DetailLink object={{ id: event.id }} className="hover:underline" title="Open this event">
            {children}
          </MikroEvent.DetailLink>
        )}
        marker={
          symbol ? (
            <span
              className={cn(
                "flex h-5 w-5 items-center justify-center overflow-hidden rounded-md border bg-background",
                own ? "border-primary/50" : "border-border",
              )}
              title={event.protocol?.name}
            >
              <ProtocolSymbol protocol={symbol} className="size-full" />
            </span>
          ) : (
            <span
              className={`flex h-5 w-5 items-center justify-center rounded-full border ${own ? "border-primary/40 bg-primary/10 text-primary" : "border-border bg-muted text-muted-foreground"}`}
            >
              <Syringe className="h-3 w-3" />
            </span>
          )
        }
      >
        <div className="flex flex-wrap items-baseline gap-x-2">
          {event.protocol ? (
            <MikroProtocol.DetailLink object={event.protocol} className="font-medium hover:underline" title="Open the protocol">
              {event.protocol.name}
            </MikroProtocol.DetailLink>
          ) : (
            <MikroEvent.DetailLink object={{ id: event.id }} className="font-medium hover:underline" title="Open this event">
              {eventName(event)}
            </MikroEvent.DetailLink>
          )}
          {!switched && <Chip>{line[0]!.role}</Chip>}
          {!switched && line[0]!.entity.id !== entityId && (
            <span className="text-xs text-muted-foreground">
              via{" "}
              <MikroEntity.DetailLink object={line[0]!.entity} className="hover:underline">
                {line[0]!.entity.name}
              </MikroEntity.DetailLink>
            </span>
          )}
          {switched &&
            // The step names what went in; what came out is the row underneath.
            froms.map((entry) => (
              <span key={entry.id} className="text-xs text-muted-foreground">
                {entry.role}{" "}
                <MikroEntity.DetailLink object={entry.entity} className="text-foreground/80 hover:underline">
                  {entry.entity.name}
                </MikroEntity.DetailLink>
              </span>
            ))}
        </div>
        <Details parts={details} />
      </Row>
  );
  if (outs.length === 0) return step;
  // Underneath the step reading down the page: after it oldest first, above it newest first.
  const became = outs.map((out) => (
    <ShowDate.Provider key={out.id} value={false}>
      <BecameRow from={froms} to={out} self={out.entity.id === entityId} compact={compact} order={order} />
    </ShowDate.Provider>
  ));
  return order === "oldest" ? (
    <>
      {step}
      {became}
    </>
  ) : (
    <>
      {became.reverse()}
      {step}
    </>
  );
};

type Mention = ListEventFragment["measured"][number];

/** The dataset a mention speaks from (a mask label: the mask), as its registry display. */
const datasetOf = (mention: Mention) => {
  const anchor = mention.anchor ?? mention.segmentation;
  if (anchor?.dataset) return { key: `a${anchor.dataset.id}`, node: <ArrayDatasetDisplay identifier="@mikro/arraydataset" id={anchor.dataset.id} /> };
  if (anchor?.table) return { key: `t${anchor.table.id}`, node: <TableDatasetDisplay identifier="@mikro/tabledataset" id={anchor.table.id} /> };
  if (anchor?.sparse) return { key: `s${anchor.sparse.id}`, node: <SparseDatasetDisplay identifier="@mikro/sparsedataset" id={anchor.sparse.id} /> };
  return null;
};

/** The data a measurement made, as the datasets' own widgets: what it looked like, not a list. */
const MeasuredData = ({ mentions }: { mentions: readonly Mention[] }) => {
  const seen = new Set<string>();
  const widgets = mentions.flatMap((mention) => {
    const dataset = datasetOf(mention);
    if (!dataset || seen.has(dataset.key)) return [];
    seen.add(dataset.key);
    return [dataset];
  });
  if (widgets.length === 0) return null;
  return (
    <div className="mt-1.5 flex flex-wrap gap-2">
      {widgets.map((widget) => (
        <div key={widget.key} className="w-60 max-w-full overflow-hidden rounded-lg border border-border/60">
          {widget.node}
        </div>
      ))}
    </div>
  );
};

const MeasurementItem = ({
  entityId,
  ancestors,
  measurement,
  related,
  born,
  compact,
}: {
  compact: boolean;
  entityId: string;
  ancestors: ReadonlySet<string>;
  measurement: ListEventFragment;
  related: (entity: string, start?: string | null) => boolean;
  born: string | null;
}) => {
  const measured = measurement.measured.filter((mention) => related(mention.entity.id, measurement.start));
  // A widget names its dataset; the line keeps what a widget cannot say: a mask's label,
  // the part it is of, the feature. Narrow, there are no widgets and the line says it all.
  const needsLine = (mention: Mention) =>
    compact || !datasetOf(mention) || mention.entity.id !== entityId || !!mention.segmentation || !!featureTag(mention.feature);
  // Its own measurement dated before it existed: the date is what the data says (a file's
  // acquisition time, say), so the record or its data is likely on the wrong thing.
  const early =
    !!born && !!measurement.start && Date.parse(measurement.start) < Date.parse(born) && measured.some((m) => m.entity.id === entityId);
  return (
    <Row
      start={measurement.start}
      compact={compact}
      tools={<EventTools event={measurement} entityId={entityId} />}
      date={(children) => (
        <MikroEvent.DetailLink object={measurement} className="hover:underline" title="Open this measurement">
          {children}
        </MikroEvent.DetailLink>
      )}
      marker={
        <span className="flex h-5 w-5 items-center justify-center rounded-md border border-border bg-muted text-foreground">
          <ScanLine className="h-3 w-3" />
        </span>
      }
    >
      <div className="flex flex-wrap items-baseline gap-x-2">
        <MikroEvent.DetailLink object={measurement} className="font-medium hover:underline">
          {eventName(measurement)}
        </MikroEvent.DetailLink>
        <Chip>measured</Chip>
        {early && (
          <Chip
            className="border-amber-500/40 text-amber-600 dark:text-amber-400"
            title={`Dated ${new Date(measurement.start!).toLocaleDateString("sv-SE")}, before it was made on ${new Date(born!).toLocaleDateString("sv-SE")}. The date comes from the data; check which thing it belongs to.`}
          >
            before it was made
          </Chip>
        )}
        {measurement.protocol && (
          <MikroProtocol.DetailLink object={measurement.protocol} className="text-xs text-muted-foreground hover:text-foreground hover:underline">
            {measurement.protocol.name}
          </MikroProtocol.DetailLink>
        )}
      </div>
      {!compact && <MeasuredData mentions={measured} />}
      <Details
        parts={[
          ...measured.filter(needsLine).map((mention) => ({
            key: mention.id,
            node: (
              <span>
                <span className="text-foreground">
                  <MentionSource source={mention} />
                </span>
                {mention.entity.id !== entityId && (
                  <>
                    {" "}
                    {ancestors.has(mention.entity.id) ? "via" : "of"}{" "}
                    <MikroEntity.DetailLink object={mention.entity} className="text-foreground hover:underline">
                      {mention.entity.name}
                    </MikroEntity.DetailLink>
                  </>
                )}
                {featureTag(mention.feature) && <> › {featureTag(mention.feature)}</>}
              </span>
            ),
          })),
          ...(measurement.note ? [{ key: "note", node: <span className="italic">{measurement.note}</span> }] : []),
        ]}
      />
    </Row>
  );
};

/**
 * A shape marking it: "Marked in <the shape>", the shape's card, and under it the
 * measurement that took the data it was drawn over, with that data; with no measurement on
 * record, the images under it. Dated when the data was taken, else when it was marked.
 */
const MarkedItem = ({ mark, start, compact, entityId }: { mark: Mark; start: string; compact: boolean; entityId: string }) => {
  const shape = mark.annotation;
  const feature = featureTag(mark.feature);
  const measurement = mark.measurement;
  // With no rail, the day goes on the card; a measurement says its own below.
  const dateInline = useContext(Flat) && !measurement;
  return (
    <Row
      start={start}
      compact={compact}
      tools={measurement ? <EventTools event={measurement} entityId={entityId} /> : undefined}
      date={(children) =>
        shape ? (
          <MikroAnnotation.DetailLink object={{ id: shape.id }} className="hover:underline" title="Open this shape">
            {children}
          </MikroAnnotation.DetailLink>
        ) : (
          plainDate(children)
        )
      }
      marker={
        <span className="flex h-5 w-5 items-center justify-center rounded-md border border-border bg-muted text-foreground">
          <PenTool className="h-3 w-3" />
        </span>
      }
    >
      <div className="flex flex-wrap items-baseline gap-x-2">
        <span className="font-medium">
          Marked in{" "}
          {shape ? (
            <MikroAnnotation.DetailLink object={{ id: shape.id }} className="hover:underline">
              {shape.name || "a shape"}
            </MikroAnnotation.DetailLink>
          ) : (
            "a shape"
          )}
        </span>
        <Chip>marked</Chip>
        {feature && <span className="text-xs text-muted-foreground">{feature}</span>}
        {dateInline && (
          <span className="text-xs text-muted-foreground">
            <When at={start} />
          </span>
        )}
      </div>
      {!compact && shape && (
        <div className="mt-1.5">
          <ShapeCard shape={shape} feature={feature} />
        </div>
      )}
      {measurement && (
        <div className="mt-2 grid gap-0.5">
          <div className="flex flex-wrap items-baseline gap-x-1.5 text-xs text-muted-foreground">
            <CornerDownRight className="h-3 w-3 shrink-0 self-center" />
            <span>drawn over data from</span>
            <ScanLine className="h-3 w-3 shrink-0 self-center text-foreground" />
            <MikroEvent.DetailLink object={measurement} className="font-medium text-foreground hover:underline">
              {eventName(measurement)}
            </MikroEvent.DetailLink>
            {measurement.start && (
              <>
                · <When at={measurement.start} />
              </>
            )}
          </div>
          {!compact && <MeasuredData mentions={measurement.measured} />}
        </div>
      )}
      {!measurement && mark.over.length > 0 && (
        // Data under it with no measurement on record: the images, by name.
        <div className="mt-2 flex flex-wrap items-baseline gap-x-1.5 text-xs text-muted-foreground">
          <CornerDownRight className="h-3 w-3 shrink-0 self-center" />
          <span>drawn over</span>
          {mark.over.map((dataset, index) => (
            <span key={dataset.id}>
              <MikroArrayDataset.DetailLink object={dataset} className="font-medium text-foreground hover:underline">
                {dataset.name}
              </MikroArrayDataset.DetailLink>
              {index < mark.over.length - 1 ? "," : null}
            </span>
          ))}
        </div>
      )}
    </Row>
  );
};

/** The measurement a mark was seen in or, none on record, the images it was drawn over. */
const sightingOf = (mark: Mark) =>
  mark.measurement ? `m${mark.measurement.id}` : `o${mark.over.map((dataset) => dataset.id).sort().join(",")}`;

/** Every mark was seen in the same measurement (and there is at least one). */
export const oneSighting = (marks: readonly Mark[]) => marks.length > 0 && new Set(marks.map(sightingOf)).size === 1;

/**
 * A structure seen in one measurement only, with no other measurement of it: there is no
 * story in time to tell, so "Seen in" shows its marks as cards, not as a timeline.
 */
export const seenInOneMeasurement = (marks: readonly Mark[], measurements: readonly { id: string }[]) =>
  oneSighting(marks) && measurements.every((measurement) => marks.some((mark) => mark.measurement?.id === measurement.id));

/**
 * When it came to be: the start of the event it came out of (a slice out of the sectioning,
 * a pup out of the birth), or null when none is recorded. The earliest, should there be two.
 */
export const bornAt = (history: readonly HistoryEntryFragment[], entityId: string): string | null => {
  let born: string | null = null;
  for (const entry of history) {
    if (entry.entity.id !== entityId) continue;
    const own = entry.event.participants.find((p) => p.id === entry.id);
    if (own?.direction !== RoleDirection.Out) continue;
    if (!born || Date.parse(entry.event.start) < Date.parse(born)) born = entry.event.start;
  }
  return born;
};

/** How many rows a long feed shows before "Show N earlier" (a couple more are shown rather than hidden). */
const ROW_LIMIT = 8;
/** A run of this many storage moves and attribute saves in a row folds into its first. */
const QUIET_RUN = 3;

const QUIET_KINDS: ReadonlySet<Entry["kind"]> = new Set(["change", "placed", "removed"]);

/** A row as drawn; the first of a folded run carries the run, to offer "+N more" / "fewer". */
type TimelineRow = { entry: Entry; run?: { key: string; size: number; folded: boolean } };

/**
 * Bookkeeping rows (storage moves, attribute saves) come in runs; QUIET_RUN or more in a
 * row show only the first until opened, so they do not push the protocol events apart.
 */
export const foldQuietRuns = (entries: readonly Entry[], unfolded: ReadonlySet<string>): TimelineRow[] => {
  const rows: TimelineRow[] = [];
  for (let i = 0; i < entries.length; ) {
    let end = i;
    while (end < entries.length && QUIET_KINDS.has(entries[end]!.kind)) end++;
    const size = end - i;
    if (size >= QUIET_RUN) {
      const key = entries[i]!.key;
      const folded = !unfolded.has(key);
      rows.push({ entry: entries[i]!, run: { key, size, folded } });
      if (!folded) for (let j = i + 1; j < end; j++) rows.push({ entry: entries[j]! });
      i = end;
    } else if (size > 0) {
      for (let j = i; j < end; j++) rows.push({ entry: entries[j]! });
      i = end;
    } else {
      rows.push({ entry: entries[i]! });
      i++;
    }
  }
  return rows;
};

/** The local day a row is on, so rows on one day say their date once. */
const dayOf = (start: string | null) => (start ? new Date(start).toLocaleDateString("sv-SE") : null);

/**
 * Its storage history as rows: put in (or moved to, when it came straight from
 * another place) and taken out. A move is one row, not a take-out and a put-in.
 */
const placementEntries = (placements: readonly StoragePlacementFragment[]): Entry[] =>
  placements.flatMap((placement): Entry[] => {
    const moved = placements.some((other) => other.id !== placement.id && other.removedAt === placement.placedAt);
    const next = placements.some((other) => other.id !== placement.id && placement.removedAt && other.placedAt === placement.removedAt);
    return [
      { kind: "placed", start: placement.placedAt, key: `p${placement.id}`, placement, moved },
      ...(placement.removedAt && !next ? [{ kind: "removed", start: placement.removedAt, key: `r${placement.id}`, placement } as Entry] : []),
    ];
  });

/**
 * What was done to an entity and when it was measured, newest first (or, `order="oldest"`,
 * as a story read from top to bottom). A protocol event is
 * a dot, a measurement a scan mark. What reached it through something it is part of reads
 * "via <that>"; a measurement of one of its parts reads "of <that>".
 */
export const EntityTimeline = ({
  entityId,
  history,
  measurements,
  ancestors,
  parts,
  inherited,
  changes = [],
  placements = [],
  marks = [],
  order = "newest",
  compact = false,
  empty = "Nothing recorded yet. Measurements come from its datasets.",
}: {
  entityId: string;
  history: readonly HistoryEntryFragment[];
  measurements: readonly ListEventFragment[];
  ancestors: ReadonlySet<string>;
  parts: ReadonlySet<string>;
  inherited: boolean;
  /** Its attribute saves (oldest first): each change after the first is a row. */
  changes?: readonly AttributeChange[];
  /** Where it was kept: each put-in, move and take-out is a row. */
  placements?: readonly StoragePlacementFragment[];
  /** The shapes marking it (a structure): each a row, carrying the measurement under it. */
  marks?: readonly Mark[];
  order?: "newest" | "oldest";
  /** Narrow (a sidebar): the date above each row, no cards. */
  compact?: boolean;
  empty?: string;
}) => {
  const [reference, pick] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [unfolded, setUnfolded] = useState<ReadonlySet<string>>(() => new Set());
  // What it is part of counts until it came out of it: the brain's story up to the
  // slicing is the slice's, the brain's later staining is not.
  const born = bornAt(history, entityId);
  const before = (start: string | null | undefined) => !born || !start || Date.parse(start) <= Date.parse(born);
  const related = (entity: string, start?: string | null) =>
    entity === entityId || parts.has(entity) || (inherited && ancestors.has(entity) && before(start));
  const markedIn = new Set(marks.flatMap((mark) => (mark.measurement ? [mark.measurement.id] : [])));
  const entries: Entry[] = [
    // One row per event: the mouse's perfusion and its brain's coming out of it are one.
    ...[
      ...history
        .filter((entry) => entry.entity.id === entityId || (inherited && before(entry.event.start)))
        .reduce((events, entry) => events.set(entry.event.id, [...(events.get(entry.event.id) ?? []), entry]), new Map<string, HistoryEntryFragment[]>())
        .values(),
    ].map((entries): Entry => ({ kind: "event", start: entries[0]!.event.start, key: `e${entries[0]!.event.id}`, entries })),
    ...measurements
      // A measurement a mark carries is said under that mark, not twice.
      .filter((measurement) => !markedIn.has(measurement.id))
      .filter((measurement) => measurement.measured.some((mention) => related(mention.entity.id, measurement.start)))
      .map((measurement): Entry => ({ kind: "measurement", start: measurement.start ?? null, key: `m${measurement.id}`, measurement })),
    ...attributeChanges(changes).map((change): Entry => ({ kind: "change", start: change.date, key: `c${change.date}`, changed: change.changed })),
    ...placementEntries(placements),
    ...marks.map((mark): Entry => ({
      kind: "marked",
      start: mark.acquiredAt ?? mark.measurement?.start ?? mark.createdAt,
      key: `k${mark.id}`,
      mark,
    })),
  ].sort((a, b) => {
    // What no one knows the day of comes first, before the dated story starts.
    if (!a.start || !b.start) return (a.start ? 1 : 0) - (b.start ? 1 : 0);
    return order === "oldest" ? a.start.localeCompare(b.start) : b.start.localeCompare(a.start);
  });

  if (entries.length === 0) {
    return (
      <div className={compact ? "text-sm text-muted-foreground" : "py-2 text-sm text-muted-foreground"}>
        {empty}
      </div>
    );
  }
  if (entries.every((entry) => entry.kind === "marked") && oneSighting(marks)) {
    return (
      <Flat.Provider value>
        <ol className="grid gap-1">
          {entries.map((entry) =>
            entry.kind === "marked" ? (
              <MarkedItem key={entry.key} mark={entry.mark} start={entry.start} compact={compact} entityId={entityId} />
            ) : null,
          )}
        </ol>
      </Flat.Provider>
    );
  }
  // Up to (and with) the step it was made in, the rail tells what it came from.
  const eraOf = (start: string | null): Era => (born && start && Date.parse(start) <= Date.parse(born) ? "before" : "own");
  const rows = foldQuietRuns(entries, unfolded);
  const cut = !showAll && rows.length > ROW_LIMIT + 2;
  const shown = cut ? rows.slice(0, ROW_LIMIT) : rows;
  const toggleRun = (key: string) =>
    setUnfolded((current) => {
      const next = new Set(current);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  const foldToggle = (row: TimelineRow) =>
    row.run ? (
      <button
        type="button"
        className="ml-1.5 rounded-full px-1.5 text-[0.7rem] text-muted-foreground/80 hover:bg-muted hover:text-foreground"
        onClick={() => toggleRun(row.run!.key)}
      >
        {row.run.folded ? `+${row.run.size - 1} more` : "fewer"}
      </button>
    ) : undefined;

  return (
    <ReferenceDay.Provider value={{ reference, pick }}>
      <ol
        className="relative"
        onMouseLeave={() => pick(null)}
        // Focus leaving the list (not moving between its links) goes back to today.
        onBlur={(event) => !event.currentTarget.contains(event.relatedTarget as Node | null) && pick(null)}
      >
        {shown.map((row, index) => {
          const { entry } = row;
          const previous = shown[index - 1]?.entry;
          return (
            <RailEra.Provider key={entry.key} value={eraOf(entry.start)}>
              <ShowDate.Provider value={!previous || dayOf(previous.start) !== dayOf(entry.start)}>
                {(() => {
                  switch (entry.kind) {
                    case "event":
                      return <EventItem entityId={entityId} entries={entry.entries} compact={compact} order={order} />;
                    case "measurement":
                      return (
                        <MeasurementItem compact={compact} entityId={entityId} ancestors={ancestors} measurement={entry.measurement} related={related} born={born} />
                      );
                    case "marked":
                      return <MarkedItem mark={entry.mark} start={entry.start} compact={compact} entityId={entityId} />;
                    case "change":
                      return <ChangeItem start={entry.start} changed={entry.changed} compact={compact} trailing={foldToggle(row)} />;
                    case "placed":
                      return (
                        <PlacementItem start={entry.start} placement={entry.placement} moved={entry.moved} compact={compact} trailing={foldToggle(row)} />
                      );
                    case "removed":
                      return <PlacementItem start={entry.start} placement={entry.placement} removed compact={compact} trailing={foldToggle(row)} />;
                  }
                })()}
              </ShowDate.Provider>
            </RailEra.Provider>
          );
        })}
        {cut && (
          <li className={cn("grid gap-x-2", compact ? "grid-cols-[1.25rem_minmax(0,1fr)]" : "grid-cols-[6.5rem_1.75rem_minmax(0,1fr)]")}>
            {!compact && <span />}
            <div className="flex justify-center">
              <span className="h-4 border-l-2 border-dotted border-border" />
            </div>
            <button
              type="button"
              className="justify-self-start rounded-md px-3 py-1 text-xs text-muted-foreground hover:bg-muted/40 hover:text-foreground"
              onClick={() => setShowAll(true)}
            >
              Show {rows.length - ROW_LIMIT} {order === "oldest" ? "later" : "earlier"}
            </button>
          </li>
        )}
      </ol>
    </ReferenceDay.Provider>
  );
};
