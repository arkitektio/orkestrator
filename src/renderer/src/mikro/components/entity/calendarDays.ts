/**
 * The change-time calendar's arithmetic, pure: which days a month shows, and which of an
 * entity's events (and its lineage's, up to where it was made) fall on each.
 */
import { type HistoryEntryFragment, type ListEventFragment } from "../../api/graphql";
import { bornAt } from "./EntityTimeline";
import { eventName } from "./Measurements";

/** The local day a moment is on, `2026-05-16`: what a calendar cell is keyed by. */
export const dayKey = (at: Date | string) => new Date(at).toLocaleDateString("sv-SE");

/** The first of the month `at` is in, at local midnight. */
export const monthOf = (at: Date) => new Date(at.getFullYear(), at.getMonth(), 1);

export const addMonths = (month: Date, by: number) => new Date(month.getFullYear(), month.getMonth() + by, 1);

/**
 * The 42 days a month's grid shows: six full weeks from the Monday on or before the 1st.
 * Always six, so the calendar keeps its size from month to month.
 */
export const monthGrid = (month: Date): Date[] => {
  const first = monthOf(month);
  const offset = (first.getDay() + 6) % 7; // Monday = 0
  return Array.from({ length: 42 }, (_, index) => new Date(first.getFullYear(), first.getMonth(), 1 - offset + index));
};

/** A day keeps its date, takes `time`'s clock (or, with none, noon: safe from zone shifts). */
export const withDay = (day: Date, time: Date | null) =>
  new Date(day.getFullYear(), day.getMonth(), day.getDate(), time?.getHours() ?? 12, time?.getMinutes() ?? 0);

/** `09:30`, for a time input. */
export const clockOf = (at: Date | null) =>
  at ? `${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}` : "";

/** The same day at `clock` (`09:30`). */
export const withClock = (at: Date, clock: string) => {
  const [hours, minutes] = clock.split(":").map(Number);
  return new Date(at.getFullYear(), at.getMonth(), at.getDate(), hours || 0, minutes || 0);
};

/** One event on the calendar: `own` when the entity took part itself, else it is its lineage's. */
export type CalendarMark = { id: string; start: string; name: string; own: boolean; measurement: boolean };

/**
 * The events the timeline shows for an entity, as calendar marks: its own, and those of what it
 * is part of up to the step it was made in; the measurements of it (or of those, before then).
 */
export const lineMarks = ({
  entityId,
  ancestors,
  history,
  measurements,
}: {
  entityId: string;
  ancestors: ReadonlySet<string>;
  history: readonly HistoryEntryFragment[];
  measurements: readonly ListEventFragment[];
}): CalendarMark[] => {
  const born = bornAt(history, entityId);
  const before = (start: string) => !born || Date.parse(start) <= Date.parse(born);
  const marks = new Map<string, CalendarMark>();
  for (const entry of history) {
    const id = entry.entity?.id;
    const own = id === entityId;
    if (!own && !(id && ancestors.has(id) && before(entry.event.start))) continue;
    const known = marks.get(entry.event.id);
    marks.set(entry.event.id, {
      id: entry.event.id,
      start: entry.event.start,
      name: eventName(entry.event),
      own: own || !!known?.own,
      measurement: false,
    });
  }
  for (const measurement of measurements) {
    if (!measurement.start) continue;
    const own = measurement.measured.some((mention) => mention.entity.id === entityId);
    const lineage = measurement.measured.some((mention) => ancestors.has(mention.entity.id)) && before(measurement.start);
    if (!own && !lineage) continue;
    marks.set(measurement.id, { id: measurement.id, start: measurement.start, name: eventName(measurement), own, measurement: true });
  }
  return [...marks.values()].sort((a, b) => a.start.localeCompare(b.start));
};
