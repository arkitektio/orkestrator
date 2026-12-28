import type { TransferCurveStop } from "../../platform/model/renderGraph";

/** The geometry of the levels plot (`LevelsEditor`): x in percent of its width, y in pixels from its top. */

export const PLOT_HEIGHT = 88;

export type Range = { min: number; max: number };

export const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

export const GAMMA_MIN = 0.1;
export const GAMMA_MAX = 9.99;

/** Window fraction where the transfer outputs 0.5 (the midtone). */
export const midFraction = (gamma: number) => Math.pow(0.5, 1 / clamp(gamma, GAMMA_MIN, GAMMA_MAX));

/** The gamma that puts 0.5 at window fraction `t`: t^gamma = 0.5. */
export const gammaAt = (t: number) => clamp(Math.log(0.5) / Math.log(clamp(t, 0.02, 0.98)), GAMMA_MIN, GAMMA_MAX);

/** Piecewise-linear curve value at RAW intensity `v` (sorted stops, clamped ends). */
export const curveAtRaw = (stops: readonly TransferCurveStop[], v: number): number => {
  if (v <= stops[0].position) return stops[0].value;
  const last = stops[stops.length - 1];
  if (v >= last.position) return last.value;
  for (let i = 1; i < stops.length; i++) {
    if (v <= stops[i].position) {
      const a = stops[i - 1];
      const b = stops[i];
      const span = b.position - a.position;
      const f = span > 0 ? (v - a.position) / span : 0;
      return a.value + (b.value - a.value) * f;
    }
  }
  return last.value;
};

/**
 * What the plot shows: where nearly all the values are (1st to 99th percentile,
 * with a margin), never past the data, and always the whole window. A few very
 * bright voxels would otherwise squeeze everything worth setting into a corner.
 */
export const focusRange = (data: Range, p1: number | null | undefined, p99: number | null | undefined, window: Range): Range => {
  const spread = p1 != null && p99 != null && p99 > p1 ? { min: p1, max: p99 } : data;
  const min = Math.min(spread.min, window.min);
  const max = Math.max(spread.max, window.max);
  const margin = (max - min) * 0.08;
  // Past the data only as far as the window itself goes.
  return {
    min: Math.min(window.min, Math.max(data.min, min - margin)),
    max: Math.max(window.max, Math.min(data.max, max + margin)),
  };
};

/** Where each count lies: the server's bins, edges (one more than the counts) or centres, else the data range divided evenly. */
const binCentres = (bins: readonly number[], count: number, data: Range): readonly number[] => {
  if (bins.length === count) return bins;
  if (bins.length === count + 1) return bins.slice(1).map((edge, i) => (edge + bins[i]) / 2);
  return Array.from({ length: count }, (_, i) => data.min + ((data.max - data.min) * i) / Math.max(count - 1, 1));
};

/**
 * One distribution as a filled SVG path over `shown`. Counts by their
 * logarithm: the background would otherwise be the only thing to see.
 * Empty when there is nothing to draw.
 */
export const areaPath = (bins: readonly number[], histogram: readonly number[], data: Range, shown: Range): string => {
  if (histogram.length < 2) return "";
  const span = Math.max(shown.max - shown.min, Number.EPSILON);
  let most = 1;
  for (const count of histogram) if (count > most) most = count;
  const top = Math.log1p(most);
  const x = (v: number) => (((v - shown.min) / span) * 100).toFixed(2);
  const centres = binCentres(bins, histogram.length, data);
  const line = histogram
    .map((count, i) => `L${x(centres[i])} ${(PLOT_HEIGHT - (Math.log1p(Math.max(count, 0)) / top) * (PLOT_HEIGHT - 8)).toFixed(1)}`)
    .join("");
  return `M${x(centres[0])} ${PLOT_HEIGHT}${line}L${x(centres[centres.length - 1])} ${PLOT_HEIGHT}Z`;
};
