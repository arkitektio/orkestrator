/**
 * How far one day is from another, in calendar days, as a timeline says it: "today",
 * "12 d ago", "in 3 d" against today; "5 d before", "12 d after", "same day" against a
 * picked row. Whole local days (midnight to midnight), not 24-hour spans, so an event in the
 * evening and one the next morning are a day apart. Past a year the years lead ("1 y 47 d").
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

/** `47 d`, `1 y 47 d`: a span of days, years first once there are any. */
export const spanLabel = (days: number): string => {
  const abs = Math.abs(days);
  const years = Math.floor(abs / 365);
  const rest = abs % 365;
  if (years === 0) return `${rest} d`;
  return rest === 0 ? `${years} y` : `${years} y ${rest} d`;
};

/**
 * `at` said against `reference`: against today ("today", "12 d ago", "in 3 d") when
 * `reference` is omitted, else against that day ("same day", "5 d before", "12 d after").
 */
export const relativeDayLabel = (at: string | Date, reference?: string | Date | null): string => {
  const days = calendarDays(at, reference ?? new Date());
  if (reference == null) {
    if (days === 0) return "today";
    return days < 0 ? `${spanLabel(days)} ago` : `in ${spanLabel(days)}`;
  }
  if (days === 0) return "same day";
  return days < 0 ? `${spanLabel(days)} before` : `${spanLabel(days)} after`;
};
