import type { AxisType } from "@/mikro/api/graphql";
import { isLoop, up, type Placed } from "./blocks";

/** An axis of the dataset, how long it is, and of which kind: null where nobody loaded that. */
export type KnownAxis = { name: string; size: number; type: `${AxisType}` | null };

/** What a dataset says of its axes, in the order of its array. */
export const knownAxes = (dataset: {
  axisNames: readonly string[];
  shape: readonly number[];
  intrinsicSystem?: { axes: readonly { name: string; type: `${AxisType}` }[] } | null;
}): KnownAxis[] => {
  const types = new Map(dataset.intrinsicSystem?.axes.map(({ name, type }) => [name, type]));
  return dataset.axisNames.map((name, index) => ({
    name,
    size: dataset.shape[index] ?? 1,
    type: types.get(name) ?? null,
  }));
};

/** The nearest loop around a read, or, where nothing repeats, all of what was recorded. */
export const turnAround = (read: Placed): Placed | undefined => {
  const around = up(read);
  return around.find(isLoop) ?? around[around.length - 1];
};

/** One position along axes of one of these kinds. */
const ONE_OF: Partial<Record<`${AxisType}`, string>> = {
  CHANNEL: "channel",
  SPECTRUM: "wavelength",
  MICROTIME: "time bin",
};

/**
 * What one turn of the loop around a read made, in a word: a pixel, a line, a
 * frame. By the kinds of the axes the loop runs over, and how much of space each
 * read in it covers, never by what an axis is called. A loop over none of the
 * dataset's axes has a name of its own. Null where nothing repeats.
 */
export const turnName = (read: Placed, axes: readonly KnownAxis[]): string | null => {
  const turn = turnAround(read);
  if (!turn || !isLoop(turn)) return null;
  const { name } = turn.block;
  if (name != null) return name;
  const over = (turn.block.over ?? []).map((one) => one.axis);
  const steps = `step along ${over.join(", ")}`;
  const looped = over.map((axis) => axes.find((one) => one.name === axis)?.type ?? null);
  const [first] = looped;
  // Pulses and echoes of a reconstruction, and axes nobody gave a kind, only have a name.
  if (!first || looped.includes(null)) return steps;
  const alone = ONE_OF[first];
  if (alone && looped.every((type) => type === first)) return alone;
  const inSpace = looped.includes("SPACE");
  if (!inSpace && !looped.includes("TIME")) return steps;

  const made = new Set([
    ...(read.block.gives ?? []).flatMap((axis) => read.raw.get(axis)?.becomes ?? [axis]),
    ...(read.block.into ?? []).map((one) => one.axis),
  ]);
  const space = axes.filter(({ type, size }) => type === "SPACE" && size > 1);
  const covered = space.filter((one) => made.has(one.name)).length;
  if (covered > 2) return "volume";
  if (covered === 2) return inSpace ? "plane" : "frame";
  if (covered === 1) return "line";
  if (!inSpace) return "time point";
  return space.length > 2 ? "voxel" : "pixel";
};
