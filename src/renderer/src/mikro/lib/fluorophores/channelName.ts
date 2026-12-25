import type { Band } from "./spectra";
import type { ChannelLight, Lit } from "./channelLight";

/**
 * What a channel is called where nobody has to type it: the fluorophore of the
 * sample it shows, and the light it was recorded with. Worked out, never stored,
 * and shown beside a typed name rather than hidden by it.
 */

export const bandText = ({ min, max }: Band): string =>
  min !== null && max !== null
    ? `${Math.round(min)}–${Math.round(max)} nm`
    : min !== null
      ? `above ${Math.round(min)} nm`
      : `below ${Math.round(max ?? 0)} nm`;

const PHOTONS: Record<number, string> = { 2: "two-photon ", 3: "three-photon " };

const litText = ({ nm, bands, photons }: Lit): string =>
  `${PHOTONS[photons] ?? ""}${nm !== null ? `${Math.round(nm)} nm` : bands.map(bandText).join(", ")}`;

const all = (texts: readonly string[]): string => [...new Set(texts)].join(" + ");

/** "488 nm → 500–550 nm": what lit it, and what of its light was let through. Null: neither is known. */
export const lightText = (light: ChannelLight | null): string | null => {
  const lit = all((light?.lit ?? []).map(litText));
  const seen = all((light?.seen ?? []).map(bandText));
  if (!seen) return lit || null;
  return lit ? `${lit} → ${seen}` : `seen at ${seen}`;
};

/** "EGFP · 488 nm → 500–550 nm". `dyes` are of the sample, or none. */
export const workedOutName = (dyes: readonly string[], light: ChannelLight | null): string | null =>
  [dyes.join(", "), lightText(light)].filter(Boolean).join(" · ") || null;
