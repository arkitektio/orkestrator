import type { ChannelLabellingQuery } from "@/mikro/api/graphql";
import type { LayerState } from "../../platform/model/layerModel";
import { layerFlavor } from "../../platform/layerui/layerIdentity";
import { channelSwatchColor } from "../../platform/layerui/renderGraphSwatch";

/** One colour on screen: the channel drawn in it, and what somebody called that. */
export type LegendEntry = { key: string; dataset: string; channel: number | null; color: string; name: string | null };

/**
 * The colours of the picture, one per channel drawn. A mask, an RGB picture and
 * a phasor map have none that stands for a channel.
 */
export const legendEntries = (layers: readonly LayerState[]): LegendEntry[] => {
  const entries = layers.flatMap((layer) => {
    const flavor = layerFlavor(layer);
    if (layer.visible === false || (flavor !== "Image" && flavor !== "Multichannel" && flavor !== "Intensity")) return [];
    const { id: dataset, name: datasetName } = layer.lens.dataset;
    return layer.channels.flatMap((node): LegendEntry[] => {
      if (node.visible === false) return [];
      const channel = node.intensityAxis ? node.intensityIndex : null;
      const color = channelSwatchColor(node);
      const name = node.label?.trim() || null;
      // Called by its dataset it has no name of its own: the page's title says that one.
      return [{ key: `${dataset}|${channel}|${color}`, dataset, channel, color, name: name === datasetName?.trim() ? null : name }];
    });
  });
  // The same channel in the same colour twice is one line.
  return [...new Map(entries.map((entry) => [entry.key, entry])).values()];
};

export type Reading = Pick<ChannelLabellingQuery["channelLabelling"]["channels"][number], "index" | "shows" | "fluorophores" | "candidates" | "conflict" | "name" | "transmitted">;
type Kind = { id: string; label: string; shortLabel?: string };

/** What a line has room for: the short name, where somebody gave one. */
export const briefly = ({ label, shortLabel }: Omit<Kind, "id">) => shortLabel || label;

const all = (labels: readonly string[]) => [...new Set(labels)].join(", ");

/**
 * What the channel is there to show: the end of each chain. What lies on the way
 * to it (the rabbit IgG a secondary binds, on the way to NeuN) is left out.
 */
const lastShown = (reading: Reading | undefined): Reading["shows"] => {
  const shows = reading?.shows ?? [];
  const goesOn = (path: readonly Kind[]) =>
    path.length > 0 && shows.some((other) => other.path.length > path.length && path.every(({ id }, index) => other.path[index]!.id === id));
  return shows.filter(({ path }) => !goesOn(path));
};

/** From each target down to its dye: NeuN, rabbit anti-NeuN, goat anti-rabbit, Alexa 488. With no target, the dyes. */
export const cascadesOf = (reading: Reading | undefined): Kind[][] => {
  const shown = lastShown(reading);
  if (shown.length > 0) return shown.map(({ kind, path }) => [kind, ...[...path].reverse().filter(({ id }) => id !== kind.id)]);
  return dyesOf(reading).map(({ id, label, shortLabel }) => [{ id, label, shortLabel }]);
};

/** The dyes behind what is shown, each with why mikro says it is this one; with no target, those on the sample. */
export const dyesOf = (reading: Reading | undefined): (Kind & { reason: string | null })[] => {
  const seen = reading?.fluorophores ?? [];
  const shown = lastShown(reading);
  const dyes = shown.length > 0 ? shown.flatMap(({ via, path }) => via ?? path[0] ?? []) : seen.filter(({ onSample }) => onSample).map(({ kind }) => kind);
  return [...new Map(dyes.map(({ id, label, shortLabel }) => [id, { id, label, shortLabel, reason: seen.find(({ kind }) => kind.id === id)?.reason ?? null }])).values()];
};

/**
 * What the target is shown by, as papers write it: "αNeuN · AF488", what binds it
 * and the dye. Only by short names somebody gave: a line has no room for the others,
 * which are on hover. Null: none has one.
 */
export const stainedBy = (reading: Reading | undefined): string | null => {
  const stains = cascadesOf(reading).flatMap((steps) => {
    const ends = steps.length > 1 ? new Map([steps[1]!, steps.at(-1)!].map((kind) => [kind.id, kind])) : new Map<string, Kind>();
    const short = [...ends.values()].flatMap(({ label, shortLabel }) => (shortLabel && shortLabel !== label ? [shortLabel] : []));
    return short.length > 0 ? [short.join(" · ")] : [];
  });
  return all(stains) || null;
};

/** Mikro cannot settle it alone: several dyes fit the light, or what is on record disagrees. */
export const isOpen = (reading: Reading | undefined): boolean => !!reading && (reading.candidates.length > 0 || !!reading.conflict);

/**
 * What a channel's line says, off mikro's answer: the target at the end of the
 * chain ("NeuN"); with none on record its dye, else what it is called, or its
 * number while somebody has to say which dye it is. Null: there is nothing to say.
 */
export const legendText = (reading: Reading | undefined, name: string | null): string | null =>
  all(cascadesOf(reading).map(([first]) => briefly(first!))) || name || reading?.name?.trim() || (isOpen(reading) ? `Channel ${reading?.index ?? ""}`.trim() : null);
