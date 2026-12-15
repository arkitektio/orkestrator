/**
 * Planned tasks (a `notBefore` ahead) stay out of the rail until shortly
 * before their time, then show as upcoming. Timers live in memory; a reload
 * re-arms them from `myTasks`.
 */

/** The server's default lead, for a task that does not name one. */
export const UPCOMING_LEAD_MS = 15 * 60_000;

type Planned = { notBefore?: string | null; remindBeforeSeconds?: number | null };

/** How long before its time `task` reminds (0: not before it starts). */
export const leadOf = (task: Planned): number =>
  task.remindBeforeSeconds == null ? UPCOMING_LEAD_MS : task.remindBeforeSeconds * 1000;

/** setTimeout's ceiling (~24.8 days); a longer wait re-arms. */
const MAX_WAIT_MS = 2 ** 31 - 1;

export const startsLater = (task: { notBefore?: string | null }, now = Date.now()): boolean =>
  !!task.notBefore && Date.parse(task.notBefore) > now;

/** When it starts, as short as is clear: 14:30, Wed 14:30, or 3 Jan 14:30. */
export const startText = (at: string, now = Date.now()): string => {
  const date = new Date(at);
  const time = { hour: "2-digit", minute: "2-digit" } as const;
  if (new Date(now).toDateString() === date.toDateString()) return date.toLocaleTimeString(undefined, time);
  const days = (date.getTime() - now) / 86_400_000;
  return date.toLocaleString(undefined, days > 0 && days < 6 ? { weekday: "short", ...time } : { day: "numeric", month: "short", ...time });
};

const timers = new Map<string, number>();

/**
 * Show `id` once it is within its lead (at once if it already
 * is). `lookup` reads the task again when the timer fires: a moved one
 * re-arms, a gone or finished one (null) is not shown.
 */
export const remindBefore = (
  id: string,
  lookup: () => Planned | null,
  show: (id: string) => void,
): void => {
  window.clearTimeout(timers.get(id));
  timers.delete(id);
  const task = lookup();
  if (!task) return;
  const wait = task.notBefore ? Date.parse(task.notBefore) - leadOf(task) - Date.now() : 0;
  if (wait <= 0) return show(id);
  timers.set(id, window.setTimeout(() => remindBefore(id, lookup, show), Math.min(wait, MAX_WAIT_MS)));
};
