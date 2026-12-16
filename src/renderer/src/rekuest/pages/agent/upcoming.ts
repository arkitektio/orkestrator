import type { ThingBookingFragment } from "../../api/graphql";

/** Both ways a thing is booked (as the agent, through its profile), once each, soonest first, not yet over. */
export const upcoming = (lists: readonly (readonly ThingBookingFragment[] | undefined)[], now: number): ThingBookingFragment[] => {
  const byId = new Map<string, ThingBookingFragment>();
  for (const list of lists) for (const booking of list ?? []) byId.set(booking.id, booking);
  return [...byId.values()].filter((booking) => new Date(booking.end).getTime() > now && !booking.task.isDone).sort((a, b) => a.start.localeCompare(b.start));
};
