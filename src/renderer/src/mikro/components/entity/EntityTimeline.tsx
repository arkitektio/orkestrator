import { MikroEntity, MikroEvent, MikroProtocol } from "@/core/linkers";
import { ArrowRight, PackageMinus, PackagePlus, PenLine, ScanLine, Syringe } from "lucide-react";
import type React from "react";
import { createContext, useContext, useState } from "react";
import { cn } from "@/core/util/utils";
import { Chip, When } from "../knowledge/parts";
import { type HistoryEntryFragment, type ListEventFragment, RoleDirection, type StoragePlacementFragment } from "../../api/graphql";
import { placeText } from "../storage/storageFacts";
import { type AttributeChange, attributeChanges, valueText } from "./attributeChanges";

export type { AttributeChange };
import { formatParameters } from "./entityFacts";
import { ProtocolSymbol } from "./KindSymbol";
import { featureTag } from "./features";
import { eventName } from "./Measurements";
import { MentionSource } from "./MentionSource";
import { relativeDayLabel } from "./relativeDays";

/** `start` is null when no one knows when it was (a measurement may say so; an event always has a day). */
type Entry =
  | { kind: "event"; start: string; key: string; entries: HistoryEntryFragment[] }
  | { kind: "measurement"; start: string | null; key: string; measurement: ListEventFragment }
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
  children,
}: {
  start: string | null;
  date: (children: React.ReactNode) => React.ReactNode;
  marker: React.ReactNode;
  compact: boolean;
  children: React.ReactNode;
}) => {
  const { pick } = useContext(ReferenceDay);
  const when = start ? (
    <>
      {date(<When at={start} />)}
      <DayLabel start={start} />
    </>
  ) : (
    date(<span className="text-[0.65rem] font-medium uppercase tracking-wider text-muted-foreground">Unknown</span>)
  );
  const asReference = { onMouseEnter: () => pick(start), onFocus: () => pick(start) };
  const rail = (
    <div className="relative flex justify-center">
      {start ? (
        <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-border" />
      ) : (
        <span className="absolute inset-y-0 left-1/2 -translate-x-1/2 border-l-2 border-dotted border-muted-foreground/40" />
      )}
      <span className="relative mt-2">{marker}</span>
    </div>
  );
  if (compact) {
    return (
      <li className="relative grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-2 pb-2" {...asReference}>
        {rail}
        <div className="min-w-0 pt-1.5 text-sm">
          <div className="text-xs">{when}</div>
          {children}
        </div>
      </li>
    );
  }
  return (
    <li className="relative grid grid-cols-[6.5rem_1.75rem_minmax(0,1fr)] gap-x-2 pb-1" {...asReference}>
      <div className="flex flex-col items-end pt-2 text-right">{when}</div>
      {rail}
      <div className="rounded-lg px-3 py-2 transition-colors hover:bg-muted/40">{children}</div>
    </li>
  );
};

/** An event's values: wrapped, two lines at most until clicked. */
const Parameters = ({ text }: { text: string }) => {
  const [open, setOpen] = useState(false);
  return (
    <button
      type="button"
      className={cn("mt-0.5 block w-full text-left text-xs text-muted-foreground", !open && "line-clamp-2")}
      title={open ? undefined : text}
      onClick={() => setOpen((shown) => !shown)}
    >
      {text}
    </button>
  );
};

/** A small mark on the rail for what is not a protocol event nor a measurement. */
const QuietMarker = ({ icon: Icon }: { icon: typeof PenLine }) => (
  <span className="flex h-5 w-5 items-center justify-center rounded-full border border-border/60 bg-background text-muted-foreground">
    <Icon className="h-3 w-3" />
  </span>
);

const plainDate = (children: React.ReactNode) => <span>{children}</span>;

const ChangeItem = ({ start, changed, compact }: { start: string; changed: [string, unknown][]; compact: boolean }) => (
  <Row start={start} compact={compact} date={plainDate} marker={<QuietMarker icon={PenLine} />}>
    <div className="text-sm text-muted-foreground">
      Set{" "}
      {changed.map(([key, value], index) => (
        <span key={key}>
          {index > 0 && ", "}
          {key} <span className="text-foreground">{value === null || value === undefined || value === "" ? "to nothing" : valueText(value)}</span>
        </span>
      ))}
    </div>
  </Row>
);

const PlacementItem = ({
  start,
  placement,
  moved,
  removed,
  compact,
}: {
  start: string;
  placement: StoragePlacementFragment;
  moved?: boolean;
  removed?: boolean;
  compact: boolean;
}) => {
  const note = removed ? placement.removalNote : placement.note;
  return (
    <Row start={start} compact={compact} date={plainDate} marker={<QuietMarker icon={removed ? PackageMinus : PackagePlus} />}>
      <div className="text-sm text-muted-foreground">
        {removed ? "Taken out of " : moved ? "Moved to " : "Put in "}
        <span className="text-foreground">{placeText(placement)}</span>
        {note && <span> · {note}</span>}
      </div>
    </Row>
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
const EventItem = ({ entityId, entries, compact }: { entityId: string; entries: HistoryEntryFragment[]; compact: boolean }) => {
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
  return (
    <Row
      start={event.start}
      compact={compact}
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
      </div>
      {switched && (
        // The line passes on here: from what went in, to what came out.
        <div className="mt-1 flex flex-wrap items-center gap-1 rounded-md bg-muted/50 px-1.5 py-1 text-xs">
          {line.map((entry, index) => (
            <span key={entry.id} className="flex min-w-0 items-center gap-1">
              {index > 0 && <ArrowRight className="size-3 shrink-0 text-muted-foreground" />}
              <span className="text-muted-foreground">{entry.role}</span>
              <MikroEntity.DetailLink
                object={entry.entity}
                className={cn("truncate hover:underline", index === line.length - 1 ? "font-medium text-foreground" : "text-foreground/80")}
              >
                {entry.entity.name}
              </MikroEntity.DetailLink>
            </span>
          ))}
        </div>
      )}
      {parameters.length > 0 && <Parameters text={parameters.join(" · ")} />}
      {event.participants.some((other) => !inLine.has(other.entity.id)) && (
        <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
          {event.participants
            .filter((other) => !inLine.has(other.entity.id))
            .map((other) => (
              <span key={other.id}>
                {other.role}{" "}
                <MikroEntity.DetailLink object={{ id: other.entity.id }} className="text-foreground hover:underline">
                  {other.entity.name}
                </MikroEntity.DetailLink>
              </span>
            ))}
        </div>
      )}
      {event.note && <div className="mt-1 text-xs text-muted-foreground">{event.note}</div>}
    </Row>
  );
};

const MeasurementItem = ({
  entityId,
  ancestors,
  measurement,
  related,
  compact,
}: {
  compact: boolean;
  entityId: string;
  ancestors: ReadonlySet<string>;
  measurement: ListEventFragment;
  related: (entity: string) => boolean;
}) => {
  const measured = measurement.measured.filter((mention) => related(mention.entity.id));
  return (
    <Row
      start={measurement.start}
      compact={compact}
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
        {measurement.protocol && (
          <MikroProtocol.DetailLink object={measurement.protocol} className="text-xs text-muted-foreground hover:text-foreground hover:underline">
            {measurement.protocol.name}
          </MikroProtocol.DetailLink>
        )}
      </div>
      <ul className="mt-1 grid gap-0.5 text-xs">
        {measured.map((mention) => {
          const own = mention.entity.id === entityId;
          return (
            <li key={mention.id} className="flex flex-wrap items-baseline gap-x-1.5">
              <MentionSource source={mention} />
              {!own && (
                <span className="text-muted-foreground">
                  {ancestors.has(mention.entity.id) ? "via" : "of"}{" "}
                  <MikroEntity.DetailLink object={mention.entity} className="text-foreground hover:underline">
                    {mention.entity.name}
                  </MikroEntity.DetailLink>
                </span>
              )}
              {featureTag(mention.feature) && <span className="text-muted-foreground">› {featureTag(mention.feature)}</span>}
            </li>
          );
        })}
      </ul>
      {measurement.note && <div className="mt-1 text-xs text-muted-foreground">{measurement.note}</div>}
    </Row>
  );
};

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
  order?: "newest" | "oldest";
  /** Narrow (a sidebar): the date above each row, no cards. */
  compact?: boolean;
  empty?: string;
}) => {
  const [reference, pick] = useState<string | null>(null);
  const related = (entity: string) => entity === entityId || parts.has(entity) || (inherited && ancestors.has(entity));
  const entries: Entry[] = [
    // One row per event: the mouse's perfusion and its brain's coming out of it are one.
    ...[
      ...history
        .filter((entry) => inherited || entry.entity.id === entityId)
        .reduce((events, entry) => events.set(entry.event.id, [...(events.get(entry.event.id) ?? []), entry]), new Map<string, HistoryEntryFragment[]>())
        .values(),
    ].map((entries): Entry => ({ kind: "event", start: entries[0]!.event.start, key: `e${entries[0]!.event.id}`, entries })),
    ...measurements
      .filter((measurement) => measurement.measured.some((mention) => related(mention.entity.id)))
      .map((measurement): Entry => ({ kind: "measurement", start: measurement.start ?? null, key: `m${measurement.id}`, measurement })),
    ...attributeChanges(changes).map((change): Entry => ({ kind: "change", start: change.date, key: `c${change.date}`, changed: change.changed })),
    ...placementEntries(placements),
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
  return (
    <ReferenceDay.Provider value={{ reference, pick }}>
      <ol
        className="relative"
        onMouseLeave={() => pick(null)}
        // Focus leaving the list (not moving between its links) goes back to today.
        onBlur={(event) => !event.currentTarget.contains(event.relatedTarget as Node | null) && pick(null)}
      >
        {entries.map((entry) => {
          switch (entry.kind) {
            case "event":
              return <EventItem key={entry.key} entityId={entityId} entries={entry.entries} compact={compact} />;
            case "measurement":
              return (
                <MeasurementItem key={entry.key} compact={compact} entityId={entityId} ancestors={ancestors} measurement={entry.measurement} related={related} />
              );
            case "change":
              return <ChangeItem key={entry.key} start={entry.start} changed={entry.changed} compact={compact} />;
            case "placed":
              return <PlacementItem key={entry.key} start={entry.start} placement={entry.placement} moved={entry.moved} compact={compact} />;
            case "removed":
              return <PlacementItem key={entry.key} start={entry.start} placement={entry.placement} removed compact={compact} />;
          }
        })}
      </ol>
    </ReferenceDay.Provider>
  );
};
