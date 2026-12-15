/**
 * Time on the lab calendar: weeks start on Monday, days are local days, and a
 * window from the server (`{ start, end }`, ISO) is cut into the days it
 * touches as minutes past local midnight. Pure, so the strip and the
 * calendar only draw.
 */

export const DAY_MINUTES = 24 * 60;
export const MINUTE_MS = 60_000;

/** The minutes a slot snaps to when picked. */
export const SNAP_MINUTES = 15;

export type Window = { start: string; end: string };
/** A window as epoch milliseconds. */
export type Span = { start: number; end: number };

export const spanOf = (window: Window): Span => ({ start: Date.parse(window.start), end: Date.parse(window.end) });

export const startOfDay = (at: Date): Date => new Date(at.getFullYear(), at.getMonth(), at.getDate());

/** Days on: calendar days, so a day across a clock change is still one day. */
export const addDays = (at: Date, days: number): Date => {
  const next = new Date(at);
  next.setDate(next.getDate() + days);
  return next;
};

/** The Monday of its week, at midnight. */
export const startOfWeek = (at: Date): Date => {
  const day = startOfDay(at);
  return addDays(day, -((day.getDay() + 6) % 7));
};

export const weekDays = (weekStart: Date): Date[] => Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));

export const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

const minutesInto = (at: Date) => at.getHours() * 60 + at.getMinutes() + at.getSeconds() / 60;

/** The part of `span` on `day`, as minutes past its midnight (0 to 1440); null when it misses the day. */
export const clipToDay = (span: Span, day: Date): { from: number; to: number } | null => {
  const dayStart = startOfDay(day).getTime();
  const dayEnd = addDays(startOfDay(day), 1).getTime();
  const start = Math.max(span.start, dayStart);
  const end = Math.min(span.end, dayEnd);
  if (end <= start) return null;
  return { from: minutesInto(new Date(start)), to: end >= dayEnd ? DAY_MINUTES : minutesInto(new Date(end)) };
};

/**
 * The hours a strip shows: from the earliest to the latest thing in its
 * days (an opening that is not the whole day, a busy time, the picked slot),
 * at least `minimum` hours, `fallback` when nothing says.
 */
export const hoursShown = (spans: readonly Span[], days: readonly Date[], fallback: [number, number] = [8, 18], minimum = 8): [number, number] => {
  let from = Infinity;
  let to = -Infinity;
  for (const span of spans) {
    for (const day of days) {
      const part = clipToDay(span, day);
      if (!part || (part.from === 0 && part.to === DAY_MINUTES)) continue;
      from = Math.min(from, part.from);
      to = Math.max(to, part.to);
    }
  }
  if (!Number.isFinite(from)) [from, to] = [fallback[0] * 60, fallback[1] * 60];
  let first = Math.floor(from / 60);
  let last = Math.ceil(to / 60);
  while (last - first < minimum) {
    if (last < 24) last += 1;
    if (last - first < minimum && first > 0) first -= 1;
    if (first === 0 && last === 24) break;
  }
  return [first, last];
};

/**
 * Where a slot starts when the free window under `at` is clicked: snapped down
 * to `step`, and moved back so `duration` still fits before the window ends.
 * Null when `at` is in no window, or the window is shorter than `duration`.
 */
export const slotAt = (free: readonly Span[], at: number, duration?: number | null, step = SNAP_MINUTES): number | null => {
  const window = free.find((span) => at >= span.start && at < span.end);
  if (!window) return null;
  const length = (duration ?? 0) * MINUTE_MS;
  if (window.end - window.start < length) return null;
  const stepMs = step * MINUTE_MS;
  let start = Math.floor(at / stepMs) * stepMs;
  if (start + length > window.end) start = Math.floor((window.end - length) / stepMs) * stepMs;
  // Snapping may step before the window opens: its opening is the first slot then.
  return Math.max(start, window.start);
};

/** `45 min`, `1 h`, `2 h 30 min`. */
export const minutesText = (minutes: number): string => {
  const rounded = Math.round(minutes);
  const hours = Math.floor(rounded / 60);
  const rest = rounded % 60;
  if (!hours) return `${rest} min`;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
};

/** `HH:MM` → minutes past midnight; `00:00` as a closing time is midnight at the day's end. */
export const parseClock = (clock: string, closing = false): number | null => {
  const match = /^(\d{1,2}):(\d{2})$/.exec(clock.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 24 || minutes > 59 || (hours === 24 && minutes > 0)) return null;
  const total = hours * 60 + minutes;
  return closing && total === 0 ? DAY_MINUTES : total;
};

export const clockOf = (minutes: number): string => {
  const clamped = Math.max(0, Math.min(DAY_MINUTES, Math.round(minutes)));
  return `${String(Math.floor(clamped / 60)).padStart(2, "0")}:${String(clamped % 60).padStart(2, "0")}`;
};

export const WEEKDAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export type Opening = { weekday: number; opens: string; closes: string };

/** What is wrong with an opening, or null: a time that is not one, or one that closes before it opens. */
export const openingProblem = (opening: Opening): string | null => {
  const opens = parseClock(opening.opens);
  const closes = parseClock(opening.closes, true);
  if (opens == null || closes == null) return "Times are HH:MM";
  if (closes <= opens) return "Closes before it opens";
  return null;
};

/** `Mon–Fri 09:00–17:00 · Sat 10:00–14:00`: days with the same hours run together. */
export const hoursText = (weekly: readonly Opening[]): string => {
  if (!weekly.length) return "Closed every day";
  const byDay = Array.from({ length: 7 }, (_, weekday) =>
    weekly
      .filter((opening) => opening.weekday === weekday)
      .sort((a, b) => (parseClock(a.opens) ?? 0) - (parseClock(b.opens) ?? 0))
      .map((opening) => `${opening.opens}–${opening.closes}`)
      .join(", "),
  );
  const runs: { first: number; last: number; text: string }[] = [];
  byDay.forEach((text, weekday) => {
    const run = runs[runs.length - 1];
    if (run && run.text === text && run.last === weekday - 1) run.last = weekday;
    else runs.push({ first: weekday, last: weekday, text });
  });
  return runs
    .filter((run) => run.text)
    .map((run) => `${WEEKDAY_SHORT[run.first]}${run.last > run.first ? `–${WEEKDAY_SHORT[run.last]}` : ""} ${run.text}`)
    .join(" · ");
};

/** `09:00`, in the viewer's clock. */
export const timeText = (at: Date | string | number) => new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/** `09:00–10:30`; one without an end is its start. */
export const rangeText = (start: Date | string | number, end?: Date | string | number | null) =>
  end != null ? `${timeText(start)}–${timeText(end)}` : timeText(start);

/** `8 – 14 Dec 2026`. */
export const weekText = (weekStart: Date): string => {
  const last = addDays(weekStart, 6);
  const sameMonth = last.getMonth() === weekStart.getMonth();
  const first = weekStart.toLocaleDateString(undefined, sameMonth ? { day: "numeric" } : { day: "numeric", month: "short" });
  return `${first} – ${last.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}`;
};

/** The time zone this machine runs in, for a setup that has none yet. */
export const localTimeZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

/** The IANA zones this runtime knows, for a picker; the local one alone where it lists none. */
export const timeZones = (): string[] => {
  const supported = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf;
  const zones = supported ? supported("timeZone") : [];
  return zones.length ? zones : [localTimeZone()];
};

const pad = (value: number) => String(value).padStart(2, "0");

/** A time as a `datetime-local` input holds it, in the viewer's clock; empty for none. */
export const toLocalInput = (at?: Date | string | number | null): string => {
  if (at == null || at === "") return "";
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

/** A `datetime-local` value back to a time; null when empty or not one. */
export const fromLocalInput = (value: string): Date | null => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};
