import type { RecordedPosition } from "./recordedGroups";

/**
 * How something was recorded is told about one channel at a time: a drawing
 * of each, and what each was set to, is too much to look at.
 */

export type Channel = { index: number; label: string | null };

/** The channels among these positions, in their order along the axis. */
export const channelsIn = (positions: readonly RecordedPosition<unknown>[]): Channel[] => {
  const found = new Map<number, string | null>();
  for (const { channel, label } of positions) {
    if (channel !== null && !found.get(channel)) found.set(channel, label ?? null);
  }
  return [...found].sort(([a], [b]) => a - b).map(([index, label]) => ({ index, label }));
};

/** The picked channel, the first while the picked one is not shown. Null: there is nothing to pick. */
export const pickedOf = (channels: readonly Channel[], picked: number | null): number | null => {
  if (channels.length < 2) return null;
  return channels.some(({ index }) => index === picked) ? picked : channels[0].index;
};

/** What is told about: every position of the picked channel. */
export const ofChannel = <R>(
  positions: readonly RecordedPosition<R>[],
  channel: number | null,
): readonly RecordedPosition<R>[] =>
  channel === null ? positions : positions.filter((position) => position.channel === channel);
