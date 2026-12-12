import { formatDistanceStrict } from "date-fns";

/**
 * How far one day is from another, in calendar days, as a timeline says it: "today",
 * "12 days ago", "7 months ago", "in 3 days" against today; "5 days before", "1 year after",
 * "same day" against a picked row. Whole local days (midnight to midnight), not 24-hour
 * spans, so an event in the evening and one the next morning are a day apart; the span is
 * worded by date-fns, rounded to its largest unit past a month.
 */

const DAY = 86_400_000;

/** Local midnight of `at`, as a day number (days since the epoch, in local time). */
const dayNumber = (at: string | Date): number => {
  const date = new Date(at);
  return Math.round(new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime() / DAY);
};

/** Calendar days from `reference` to `at`: positive when `at` is later. */
export const calendarDays = (at: string | Date, reference: string | Date = new Date()): number =>
  dayNumber(at) - dayNumber(reference);

/** "3 days", "7 months", "1 year": a span of whole days in words, rounded to its largest unit (date-fns). */
export const spanLabel = (days: number): string =>
  formatDistanceStrict(0, Math.abs(days) * DAY, { roundingMethod: "round", unit: Math.abs(days) < 30 ? "day" : undefined });

/**
 * `at` said against `reference`: against today ("today", "yesterday", "12 days ago",
 * "7 months ago", "in 3 days") when `reference` is omitted, else against that day ("same
 * day", "5 days before", "1 year after").
 */
export const relativeDayLabel = (at: string | Date, reference?: string | Date | null): string => {
  const days = calendarDays(at, reference ?? new Date());
  if (reference == null) {
    if (days === 0) return "today";
    if (days === -1) return "yesterday";
    if (days === 1) return "tomorrow";
    return days < 0 ? `${spanLabel(days)} ago` : `in ${spanLabel(days)}`;
  }
  if (days === 0) return "same day";
  return days < 0 ? `${spanLabel(days)} before` : `${spanLabel(days)} after`;
};
