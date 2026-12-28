import { slicePins, type LensPin } from "@/mikro/lenses";

type Slices = Parameters<typeof slicePins>[0];

/** What the pins are read from: a layer as the server sends it, or normalized (`sourceSlices`: its lens has lost the channel slice). */
export type Selecting = {
  sourceSlices?: Slices;
  lens?: { slices?: Slices; dataset?: { axisNames?: readonly string[]; shape?: readonly number[] } };
};

/**
 * The positions a layer's selection leaves no choice about: what its lens pins,
 * the only position of an axis that has just one (nobody slices it, and an
 * anchor may still name it), and its channel axis at `channel` where one is
 * asked about.
 */
export const pinsAt = ({ sourceSlices, lens }: Selecting, channelAxis: string | null, channel?: number): LensPin[] => {
  const pins = new Map(slicePins(sourceSlices ?? lens?.slices ?? []).map(({ axis, value }) => [axis, value]));
  const { axisNames = [], shape = [] } = lens?.dataset ?? {};
  axisNames.forEach((axis, index) => {
    if (shape[index] === 1) pins.set(axis, 0);
  });
  if (channelAxis !== null && channel !== undefined) pins.set(channelAxis, channel);
  return [...pins].map(([axis, value]) => ({ axis, value }));
};
