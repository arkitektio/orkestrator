import { MikroEntity, MikroEvent, MikroProtocol } from "@/core/linkers";
import { ScanLine, Syringe } from "lucide-react";
import type React from "react";
import { createContext, useContext, useState } from "react";
import { cn } from "@/core/util/utils";
import { Chip, When } from "../knowledge/parts";
import type { HistoryEntryFragment, ListEventFragment } from "../../api/graphql";
import { formatParameters } from "./entityFacts";
import { featureTag } from "./features";
import { eventName } from "./Measurements";
import { MentionSource } from "./MentionSource";
import { relativeDayLabel } from "./relativeDays";

/** `start` is null when no one knows when it was (a measurement may say so; an event always has a day). */
type Entry =
  | { kind: "event"; start: string; key: string; entry: HistoryEntryFragment }
  | { kind: "measurement"; start: string | null; key: string; measurement: ListEventFragment };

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
    <li className="relative grid grid-cols-[6.5rem_1.75rem_minmax(0,1fr)] gap-x-2 pb-3" {...asReference}>
      <div className="flex flex-col items-end pt-2 text-right">{when}</div>
      {rail}
      <div className="rounded-lg border border-border bg-card px-3 py-2">{children}</div>
    </li>
  );
};

const EventItem = ({ entityId, entry, compact }: { entityId: string; entry: HistoryEntryFragment; compact: boolean }) => {
  const { event } = entry;
  const inherited = entry.entity.id !== entityId;
  // An occurrence follows no protocol: nothing declares parameters.
  const parameters = [
    formatParameters(event.parameters, event.protocolVersion?.parameters ?? []),
    formatParameters(entry.parameters, event.protocolVersion?.roles.find((r) => r.key === entry.role)?.parameters ?? []),
  ].filter(Boolean);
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
        <span
          className={`flex h-5 w-5 items-center justify-center rounded-full border ${inherited ? "border-border bg-muted text-muted-foreground" : "border-primary/40 bg-primary/10 text-primary"}`}
        >
          <Syringe className="h-3 w-3" />
        </span>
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
        <Chip>{entry.role}</Chip>
        {inherited && (
          <span className="text-xs text-muted-foreground">
            via{" "}
            <MikroEntity.DetailLink object={entry.entity} className="hover:underline">
              {entry.entity.name}
            </MikroEntity.DetailLink>
          </span>
        )}
      </div>
      {parameters.length > 0 && <div className="mt-0.5 text-xs">{parameters.join(" · ")}</div>}
      {event.participants.length > 1 && (
        <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
          {event.participants
            .filter((other) => other.entity.id !== entry.entity.id)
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
  order?: "newest" | "oldest";
  /** Narrow (a sidebar): the date above each row, no cards. */
  compact?: boolean;
  empty?: string;
}) => {
  const [reference, pick] = useState<string | null>(null);
  const related = (entity: string) => entity === entityId || parts.has(entity) || (inherited && ancestors.has(entity));
  const entries: Entry[] = [
    ...history
      .filter((entry) => inherited || entry.entity.id === entityId)
      .map((entry): Entry => ({ kind: "event", start: entry.event.start, key: `e${entry.id}`, entry })),
    ...measurements
      .filter((measurement) => measurement.measured.some((mention) => related(mention.entity.id)))
      .map((measurement): Entry => ({ kind: "measurement", start: measurement.start ?? null, key: `m${measurement.id}`, measurement })),
  ].sort((a, b) => {
    // What no one knows the day of comes first, before the dated story starts.
    if (!a.start || !b.start) return (a.start ? 1 : 0) - (b.start ? 1 : 0);
    return order === "oldest" ? a.start.localeCompare(b.start) : b.start.localeCompare(a.start);
  });

  if (entries.length === 0) {
    return (
      <div className={compact ? "text-sm text-muted-foreground" : "rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground"}>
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
        {entries.map((entry) =>
          entry.kind === "event" ? (
            <EventItem key={entry.key} entityId={entityId} entry={entry.entry} compact={compact} />
          ) : (
            <MeasurementItem key={entry.key} compact={compact} entityId={entityId} ancestors={ancestors} measurement={entry.measurement} related={related} />
          ),
        )}
      </ol>
    </ReferenceDay.Provider>
  );
};
