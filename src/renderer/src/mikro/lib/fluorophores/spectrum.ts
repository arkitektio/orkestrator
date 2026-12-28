import type { ChannelLight } from "./channelLight";
import type { Band } from "./bands";

export type Point = readonly [nm: number, value: number];
/** A dye as it is drawn: whole curves where they were measured, else only where their tops are. */
export type DyeSpectrum = {
  id: string;
  label: string;
  excitation: readonly Point[];
  emission: readonly Point[];
  peaks: { excitation: number | null; emission: number | null };
};

/** Outside this nothing of a dye is seen by a microscope: a curve's far ends do not squeeze the rest. */
const WIDEST = { from: 300, to: 900 };
const MARGIN = 20;

/** Two photons at once excite as one of half the wavelength: that is where it meets the excitation curve. */
export const excitesAt = ({ nm, photons }: { nm: number; photons: number }) => nm / photons;

const ends = ({ min, max }: Band) => [min, max].filter((end): end is number => end !== null);

/** The wavelengths to draw: all that is there of the curves (over 1 % of their top), and of the channel's light. */
export const spanOf = (dyes: readonly DyeSpectrum[], light: ChannelLight | null): { from: number; to: number } | null => {
  const at = [
    ...dyes.flatMap(({ excitation, emission, peaks }) => [
      ...[...excitation, ...emission].filter(([, value]) => value > 0.01).map(([nm]) => nm),
      ...[peaks.excitation, peaks.emission].filter((nm): nm is number => nm !== null),
    ]),
    ...(light?.lit ?? []).flatMap(({ nm, bands, photons }) => (nm !== null ? [excitesAt({ nm, photons })] : bands.flatMap(ends))),
    ...(light?.seen ?? []).flatMap(ends),
  ].filter((nm) => nm >= WIDEST.from && nm <= WIDEST.to);
  if (at.length === 0) return null;
  return { from: Math.min(...at) - MARGIN, to: Math.max(...at) + MARGIN };
};
