import type { ChannelLight, Lit } from "./channelLight";
import { emittedInto, excitedBy, excitedByBand, type Band, type Spectrum } from "./spectra";

/**
 * Which of the fluorophores in a sample each channel shows. Worked out here, never
 * stored: a person keeps an answer by saying that the channel detects it.
 * Always with its reason.
 */

export type DyeLike = {
  id: string;
  label: string;
  key: string;
  /** Null: not even its peaks are known. */
  spectrum: Spectrum | null;
};

export type ChannelLike = {
  index: number | null;
  name: string | null;
  light: ChannelLight | null;
};

export type Fit<D extends DyeLike> = {
  dye: D;
  /** 0 to 1. Null: nothing to compare. */
  score: number | null;
  reason: string;
};

export type Match<D extends DyeLike> = {
  /** Null: not clear. */
  shows: (Fit<D> & { by: "name" | "light" }) | null;
  /** All that it can be, the best first. Empty where it is clear. */
  candidates: Fit<D>[];
};

/*
 * Set by the measured spectra of common dyes in common channels: a right one
 * scores 0.2 to 0.7, but DAPI and Hoechst at 405 nm only 0.02 to 0.04, and a
 * wrong one mostly below 0.005.
 */
/** Below this a dye is not seen in a channel. */
const LEAST = 0.005;
/** And below this it may be, but is never taken for granted, not even where it is the only one. */
const WELL = 0.015;
/** The best has to be this many times better than the next. */
const CLEARLY = 2;
/** A dye seen this many times better in another channel only leaks into this one. */
const LEAKS = 10;

const percent = (part: number): string => `${Math.round(part * 100)}%`;
const bandText = ({ min, max }: Band): string =>
  min !== null && max !== null
    ? `${Math.round(min)}–${Math.round(max)} nm`
    : min !== null
      ? `above ${Math.round(min)} nm`
      : `below ${Math.round(max ?? 0)} nm`;

const takesIn = (spectrum: Spectrum, { nm, bands, photons }: Lit): number =>
  nm !== null
    ? excitedBy(spectrum, nm / photons)
    : Math.max(0, ...bands.map((band) => excitedByBand(spectrum, band)));

/** How much of a dye a channel sees: how well its light excites it, times how much of its glow is let through. */
export const fitOf = <D extends DyeLike>(dye: D, light: ChannelLight | null): Fit<D> => {
  const { spectrum, label } = dye;
  if (!spectrum) return { dye, score: null, reason: `The spectrum of ${label} isn't known.` };
  const said: string[] = [];
  let score: number | null = null;
  if (light?.lit && spectrum.excitation.length > 0) {
    const [best] = light.lit.map((lit) => ({ lit, taken: takesIn(spectrum, lit) })).sort((a, b) => b.taken - a.taken);
    score = best.taken;
    said.push(`the ${best.lit.name} excites it at ${percent(best.taken)} of its best`);
  }
  if (light?.seen && spectrum.emission.length > 0) {
    const share = emittedInto(spectrum, light.seen);
    score = (score ?? 1) * share;
    said.push(`${percent(share)} of its light falls into ${light.seen.map(bandText).join(" and ")}`);
  }
  if (score === null) return { dye, score, reason: "Nobody recorded which light this channel used." };
  const roughly = spectrum.measured ? "" : " (from its peaks only)";
  return { dye, score, reason: `${label}: ${said.join(", and ")}${roughly}.` };
};

const normal = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Whether a channel's name spells a dye's, on whole words: "Leica/ECFP" spells ECFP, "A" is in neither. */
const isNamed = ({ label, key }: DyeLike, name: string | null): boolean => {
  const words = (name ?? "").toLowerCase().match(/[a-z0-9]+/g) ?? [];
  const spans = new Set(words.flatMap((_, from) => words.slice(from).map((_, to) => words.slice(from, from + to + 1).join(""))));
  return [label, key].some((said) => normal(said) !== "" && spans.has(normal(said)));
};

const NEAR = 5;
/** Two channels of one colour, as the confocal and the STED picture of one stain: both may show the same dye. */
const isSameColour = (one: ChannelLight | null, other: ChannelLight | null): boolean => {
  if (!one?.lit || !other?.lit || !one.seen || !other.seen) return false;
  const middle = ({ nm, bands }: Lit): number | null =>
    nm ?? (bands[0]?.min != null && bands[0].max != null ? (bands[0].min + bands[0].max) / 2 : null);
  const near = one.lit.some((a) =>
    other.lit!.some((b) => {
      const [x, y] = [middle(a), middle(b)];
      return x !== null && y !== null && Math.abs(x - y) <= NEAR;
    }),
  );
  const share = one.seen.some((a) =>
    other.seen!.some((b) => (a.min ?? 0) < (b.max ?? Infinity) && (b.min ?? 0) < (a.max ?? Infinity)),
  );
  return near && share;
};

/**
 * All channels at once: what one clearly shows is no longer a question for the
 * others, unless they are of its colour. `said` is what a person said a channel
 * detects, by its place in `channels`.
 */
export const matched = <D extends DyeLike>(
  channels: readonly ChannelLike[],
  dyes: readonly D[],
  said: ReadonlyMap<number, readonly string[]> = new Map(),
): Match<D>[] => {
  const settled = new Map<number, readonly string[]>(said);
  const shows = new Map<number, Match<D>["shows"]>();
  const settle = (place: number, fit: Fit<D>, by: "name" | "light") => {
    settled.set(place, [fit.dye.id]);
    shows.set(place, { ...fit, by });
  };

  channels.forEach(({ name, light }, place) => {
    if (settled.has(place)) return;
    const named = dyes.filter((dye) => isNamed(dye, name));
    if (named.length !== 1) return;
    const [dye] = named;
    settle(place, { ...fitOf(dye, light), reason: `The channel is called “${name}”.` }, "name");
  });

  const fits = channels.map(({ light }) =>
    dyes.map((dye) => fitOf(dye, light)).sort((a, b) => (b.score ?? -1) - (a.score ?? -1)),
  );
  /** What is left for a channel, without what others show. */
  const leftFor = (place: number): Fit<D>[] => {
    const taken = new Set(
      [...settled].flatMap(([other, ids]) =>
        isSameColour(channels[place].light, channels[other].light) ? [] : ids,
      ),
    );
    return fits[place].filter(({ dye, score }) => !taken.has(dye.id) && (score === null || score >= LEAST));
  };

  const leaks = (place: number, { dye, score }: Fit<D>): boolean =>
    fits.some(
      (others, other) =>
        !isSameColour(channels[place].light, channels[other].light) &&
        others.some((one) => one.dye.id === dye.id && (one.score ?? 0) >= LEAKS * (score ?? 0)),
    );

  for (;;) {
    // The best fit first: a weak one must not take a dye from where it belongs.
    let best: { place: number; fit: Fit<D>; score: number } | null = null;
    for (let place = 0; place < channels.length; place += 1) {
      if (settled.has(place)) continue;
      const left = leftFor(place);
      const [first, second] = left;
      // One whose spectrum nobody knows could be it as well.
      if (!first || first.score === null || first.score < WELL || left.some(({ score }) => score === null)) continue;
      if (second && first.score < CLEARLY * second.score!) continue;
      if (leaks(place, first)) continue;
      if (!best || first.score > best.score) best = { place, fit: first, score: first.score };
    }
    if (!best) break;
    settle(best.place, best.fit, "light");
  }

  return channels.map((_, place) => ({
    shows: shows.get(place) ?? null,
    candidates: settled.has(place) ? [] : leftFor(place),
  }));
};
