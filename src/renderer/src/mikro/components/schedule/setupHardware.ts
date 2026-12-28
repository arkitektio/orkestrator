import type { DetailSetupFragment, PartRefFragment, SetSetupPartsInput } from "@/mikro/api/graphql";

/**
 * The parts of a setup and when each was there. mikro takes the whole list at
 * once, so every change is made to the list as it stands and sent back. Times
 * stay as the server said them: one nobody touched goes back unchanged.
 */
export type PartStay = { part: PartRefFragment; since: string | null; until: string | null };

export const staysOf = (setup: Pick<DetailSetupFragment, "parts">): PartStay[] =>
  setup.parts.map(({ part, since, until }) => ({ part, since: since ?? null, until: until ?? null }));

export const isThere = ({ until }: { until?: string | null }, now = new Date()) => !until || new Date(until) > now;

/** Those still there first; the order there was otherwise. */
export const thereFirst = <T extends { until?: string | null }>(stays: readonly T[], now = new Date()): T[] => [
  ...stays.filter((one) => isThere(one, now)),
  ...stays.filter((one) => !isThere(one, now)),
];

/** Parts put in for a time. One that is there already stays as it is; one that was there before comes back. */
export const withParts = (
  stays: readonly PartStay[],
  parts: readonly PartRefFragment[],
  time: { since: string | null; until: string | null } = { since: null, until: null },
): PartStay[] => {
  const there = new Set(stays.filter((one) => isThere(one)).map(({ part }) => part.id));
  return [...stays, ...parts.filter(({ id }) => !there.has(id)).map((part) => ({ part, ...time }))];
};

/** It would leave before it came. */
export const isBackwards = ({ since, until }: Pick<PartStay, "since" | "until">) => !!since && !!until && new Date(until) < new Date(since);

export const setupPartsInput = (setup: string, stays: readonly PartStay[]): SetSetupPartsInput => ({
  setup,
  parts: stays.map(({ part, since, until }) => ({ part: part.id, since, until })),
});

const day = (at: string) => new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** "always", "since 3 Mar 2026", "until 4 May 2026", "3 Mar 2026 – 4 May 2026". */
export const stayText = ({ since, until }: { since?: string | null; until?: string | null }): string => {
  if (since && until) return `${day(since)} – ${day(until)}`;
  if (since) return `since ${day(since)}`;
  return until ? `until ${day(until)}` : "always";
};
