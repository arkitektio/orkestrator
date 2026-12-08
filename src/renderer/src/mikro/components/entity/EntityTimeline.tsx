import { MikroEntity, MikroEntityKind, MikroMeasurementEvent, MikroProtocolEvent } from "@/core/linkers";
import { ScanLine, Syringe } from "lucide-react";
import type React from "react";
import { Chip, When } from "../knowledge/parts";
import type { HistoryEntryFragment, ListMeasurementEventFragment } from "../../api/graphql";
import { agoLabel, formatParameters } from "./entityFacts";
import { measurementName } from "./Measurements";
import { MentionSource } from "./MentionSource";

type Entry =
  | { kind: "event"; start: string; key: string; entry: HistoryEntryFragment }
  | { kind: "measurement"; start: string; key: string; measurement: ListMeasurementEventFragment };

/** One row of the feed: the date in a gutter, a marker on the rail, the card beside it. */
const Row = ({ start, marker, children }: { start: string; marker: React.ReactNode; children: React.ReactNode }) => (
  <li className="relative grid grid-cols-[6.5rem_1.75rem_minmax(0,1fr)] gap-x-2 pb-3">
    <div className="pt-2 text-right">
      <When at={start} />
      <div className="text-[0.65rem] text-muted-foreground">{agoLabel(start)}</div>
    </div>
    <div className="relative flex justify-center">
      <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-border" />
      <span className="relative mt-2">{marker}</span>
    </div>
    <div className="rounded-lg border border-border bg-card px-3 py-2">{children}</div>
  </li>
);

const EventItem = ({ entityId, entry }: { entityId: string; entry: HistoryEntryFragment }) => {
  const { event } = entry;
  const inherited = entry.entity.id !== entityId;
  const parameters = [
    formatParameters(event.parameters, event.protocolVersion.parameters),
    formatParameters(entry.parameters, event.protocolVersion.roles.find((r) => r.key === entry.role)?.parameters ?? []),
  ].filter(Boolean);
  return (
    <Row
      start={event.start}
      marker={
        <span
          className={`flex h-5 w-5 items-center justify-center rounded-full border ${inherited ? "border-border bg-muted text-muted-foreground" : "border-primary/40 bg-primary/10 text-primary"}`}
        >
          <Syringe className="h-3 w-3" />
        </span>
      }
    >
      <div className="flex flex-wrap items-baseline gap-x-2">
        <MikroProtocolEvent.DetailLink object={{ id: event.id }} className="font-medium hover:underline">
          {event.protocol.name}
        </MikroProtocolEvent.DetailLink>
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
}: {
  entityId: string;
  ancestors: ReadonlySet<string>;
  measurement: ListMeasurementEventFragment;
  related: (entity: string) => boolean;
}) => {
  const measured = measurement.measured.filter((mention) => related(mention.entity.id));
  return (
    <Row
      start={measurement.start}
      marker={
        <span className="flex h-5 w-5 items-center justify-center rounded-md border border-border bg-muted text-foreground">
          <ScanLine className="h-3 w-3" />
        </span>
      }
    >
      <div className="flex flex-wrap items-baseline gap-x-2">
        <MikroMeasurementEvent.DetailLink object={measurement} className="font-medium hover:underline">
          {measurementName(measurement)}
        </MikroMeasurementEvent.DetailLink>
        <Chip>measured</Chip>
        {measurement.protocol && <span className="text-xs text-muted-foreground">{measurement.protocol.name}</span>}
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
              {mention.region && (
                <MikroEntityKind.DetailLink object={mention.region} className="text-muted-foreground hover:underline">
                  · {mention.region.label}
                </MikroEntityKind.DetailLink>
              )}
            </li>
          );
        })}
      </ul>
      {measurement.note && <div className="mt-1 text-xs text-muted-foreground">{measurement.note}</div>}
    </Row>
  );
};

/**
 * What was done to an entity and when it was measured, newest first. A protocol event is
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
}: {
  entityId: string;
  history: readonly HistoryEntryFragment[];
  measurements: readonly ListMeasurementEventFragment[];
  ancestors: ReadonlySet<string>;
  parts: ReadonlySet<string>;
  inherited: boolean;
}) => {
  const related = (entity: string) => entity === entityId || parts.has(entity) || (inherited && ancestors.has(entity));
  const entries: Entry[] = [
    ...history
      .filter((entry) => inherited || entry.entity.id === entityId)
      .map((entry): Entry => ({ kind: "event", start: entry.event.start, key: `e${entry.id}`, entry })),
    ...measurements
      .filter((measurement) => measurement.measured.some((mention) => related(mention.entity.id)))
      .map((measurement): Entry => ({ kind: "measurement", start: measurement.start, key: `m${measurement.id}`, measurement })),
  ].sort((a, b) => b.start.localeCompare(a.start));

  if (entries.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
        Nothing recorded yet. Record an event on a protocol’s page, or a measurement from its datasets.
      </div>
    );
  }
  return (
    <ol className="relative">
      {entries.map((entry) =>
        entry.kind === "event" ? (
          <EventItem key={entry.key} entityId={entityId} entry={entry.entry} />
        ) : (
          <MeasurementItem key={entry.key} entityId={entityId} ancestors={ancestors} measurement={entry.measurement} related={related} />
        ),
      )}
    </ol>
  );
};
