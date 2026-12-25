import type { Curve } from "../../../../../main/fpbase/protocol";

/** How a dye takes light in and gives it off, and what is left of that through a window. All in nanometres. */

/** Open where one end is null. */
export type Band = { min: number | null; max: number | null };

export type Spectrum = {
  excitation: Curve;
  emission: Curve;
  /** False: only its peaks are known, and the curves are drawn around them. */
  measured: boolean;
};

const inBand = (nm: number, { min, max }: Band): boolean => (min === null || nm >= min) && (max === null || nm <= max);

/** Between two points of a curve, straight. Nothing outside of what was measured. */
export const valueAtNm = (curve: Curve, nm: number): number => {
  const after = curve.findIndex(([at]) => at >= nm);
  if (after < 0) return 0;
  const [at, value] = curve[after];
  if (at === nm) return Math.max(0, value);
  if (after === 0) return 0;
  const [before, held] = curve[after - 1];
  return Math.max(0, held + ((value - held) * (nm - before)) / (at - before));
};

const highest = (curve: Curve): number => curve.reduce((most, [, value]) => Math.max(most, value), 0);

/** How well this wavelength excites it, next to its best one: 0 to 1. */
export const excitedBy = ({ excitation }: Spectrum, nm: number): number => {
  const most = highest(excitation);
  return most > 0 ? valueAtNm(excitation, nm) / most : 0;
};

/** Every nanometre a curve covers, so that one measured in steps of five weighs as one in steps of one. */
const eachNm = (curve: Curve): number[] => {
  if (curve.length === 0) return [];
  const [first, last] = [Math.ceil(curve[0][0]), Math.floor(curve[curve.length - 1][0])];
  return Array.from({ length: Math.max(0, last - first + 1) }, (_, step) => first + step);
};

/** The same for a window of light, on average over it. */
export const excitedByBand = (spectrum: Spectrum, band: Band): number => {
  const within = eachNm(spectrum.excitation).filter((nm) => inBand(nm, band));
  // Narrower than a nanometre, or beside the curve.
  if (within.length === 0) return band.min !== null && band.max !== null ? excitedBy(spectrum, (band.min + band.max) / 2) : 0;
  const { min, max } = band;
  // What of the window the curve does not reach excites nothing.
  const width = min !== null && max !== null ? Math.max(within.length, max - min) : within.length;
  return within.reduce((sum, nm) => sum + excitedBy(spectrum, nm), 0) / width;
};

/** How much of the light it gives off falls into these windows: 0 to 1. */
export const emittedInto = ({ emission }: Spectrum, bands: readonly Band[]): number => {
  let all = 0;
  let seen = 0;
  for (const nm of eachNm(emission)) {
    const value = valueAtNm(emission, nm);
    all += value;
    if (bands.some((band) => inBand(nm, band))) seen += value;
  }
  return all > 0 ? seen / all : 0;
};

/** The wavelengths let through by both. */
export const overlapOf = (some: readonly Band[], others: readonly Band[]): Band[] =>
  some.flatMap((one) =>
    others.flatMap((other): Band[] => {
      const min = one.min === null ? other.min : other.min === null ? one.min : Math.max(one.min, other.min);
      const max = one.max === null ? other.max : other.max === null ? one.max : Math.min(one.max, other.max);
      return min !== null && max !== null && min >= max ? [] : [{ min, max }];
    }),
  );

/** How wide a dye's curve is on the blue and on the red side of its peak, as most organic dyes are. */
const WIDTHS = { excitation: [28, 18], emission: [13, 30] } as const;

const around = (peak: number, [blue, red]: readonly [number, number]): Curve =>
  Array.from({ length: 301 }, (_, step): [number, number] => {
    const nm = Math.round(peak) - 150 + step;
    const width = nm < peak ? blue : red;
    return [nm, Math.exp(-((nm - peak) ** 2) / (2 * width ** 2))];
  });

/** A stand-in where only the peaks are known. */
export const aroundPeaks = (excitation: number | null, emission: number | null): Spectrum | null =>
  excitation === null && emission === null
    ? null
    : {
        excitation: excitation === null ? [] : around(excitation, WIDTHS.excitation),
        emission: emission === null ? [] : around(emission, WIDTHS.emission),
        measured: false,
      };
