import type { Band } from "./bands";
import type { ChannelLight, Lit } from "./channelLight";

/**
 * The light a channel was recorded with, in words. Read off its recording, never
 * stored, and shown beside a typed name rather than hidden by it. Which
 * fluorophore it shows, mikro says.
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
