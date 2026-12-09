/** How an expiry date reads next to today: "expired 3 days ago", "expires today", "expires in 12 days". */

export type ExpiryTone = "expired" | "soon" | "later";

/** Within this many days, an expiry needs someone: it shows on the home page. */
export const SOON_DAYS = 30;

const DAY = 24 * 60 * 60 * 1000;

/** Whole days from `today` to an ISO date (`2027-01-15`), both read as calendar days in UTC. */
export const daysUntil = (iso: string, today: Date = new Date()): number => {
  const [year, month, day] = iso.split("-").map(Number);
  const then = Date.UTC(year!, month! - 1, day!);
  const now = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((then - now) / DAY);
};

export const expiryOf = (iso: string, today: Date = new Date()): { text: string; tone: ExpiryTone } => {
  const days = daysUntil(iso, today);
  const tone: ExpiryTone = days < 0 ? "expired" : days <= SOON_DAYS ? "soon" : "later";
  if (days < -1) return { text: `expired ${-days} days ago`, tone };
  if (days === -1) return { text: "expired yesterday", tone };
  if (days === 0) return { text: "expires today", tone };
  if (days === 1) return { text: "expires tomorrow", tone };
  return { text: `expires in ${days} days`, tone };
};

/** The last day that counts as soon, as an ISO date: what the home page asks the server for. */
export const soonBefore = (today: Date = new Date()): string => {
  const until = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate() + SOON_DAYS));
  return until.toISOString().slice(0, 10);
};
