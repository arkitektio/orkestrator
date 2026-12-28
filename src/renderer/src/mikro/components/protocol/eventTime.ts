import { clockOf, withDay } from "../entity/calendarDays";

/** When an event was: a start and an end, either unknown. */
export type EventTime = { start?: Date; end?: Date };

const MINUTE = 60_000;

/** Lengths offered for an end, as a protocol's steps are timed. */
export const LENGTHS = [
  { label: "30 min", minutes: 30 },
  { label: "1 h", minutes: 60 },
  { label: "2 h", minutes: 120 },
  { label: "1 day", minutes: 24 * 60 },
] as const;

export const after = (start: Date, minutes: number) => new Date(start.getTime() + minutes * MINUTE);

/** The minute it is: what a person means by now. */
export const thisMinute = () => {
  const now = new Date();
  now.setSeconds(0, 0);
  return now;
};

/** A day picked keeps the clock there was; on the day of `near`, what it comes after, never before it. */
export const pickDay = (day: Date, value?: Date, near?: Date): Date => {
  const picked = withDay(day, value ?? near ?? new Date());
  return near && picked < near && picked.toDateString() === near.toDateString() ? near : picked;
};

/** A new start; an end moves with it, so the event stays as long as it was. */
export const withStart = (time: EventTime, start: Date | undefined): EventTime => ({
  start,
  end: start && time.start && time.end ? new Date(time.end.getTime() + start.getTime() - time.start.getTime()) : time.end,
});

/** "28 Dec 2026, 11:33"; only the clock when it is on the day of `sameAs`. */
export const timeLabel = (at: Date, sameAs?: Date): string =>
  sameAs?.toDateString() === at.toDateString()
    ? clockOf(at)
    : `${at.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}, ${clockOf(at)}`;

export const endsEarly = ({ start, end }: EventTime): boolean => !!start && !!end && end < start;
