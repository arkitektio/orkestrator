import type { ComparedPoint } from "../../platform/layerui/attributeComparison";
import type { ProbeResult } from "../../platform/probe/probeTypes";
import { formatProbeValue } from "../../platform/probe/valueFormat";

/**
 * The probed places as ONE table: a row per place, a column per channel. The
 * layers of a dataset read the same voxels, so they share its columns, each
 * lending the names it knows; four layers of one image are not four tables.
 */

/** One layer's reading at a place; in a row's own right, the hit itself. */
export type ProbeReading = { point: ComparedPoint; probe: ProbeResult };

export type TableLayer = {
  id: string;
  name: string;
  dataset: string;
  datasetName: string;
  /** What the layer calls its channels, by their place along the axis. */
  labels: readonly (readonly [index: number, label: string])[];
};

export type ProbeCell = {
  text: string;
  /** Not the full-resolution value: read from a coarser level, or not in memory. */
  approximate: boolean;
  title: string;
};

export type ProbeColumn = { key: string; label: string };
export type ProbeColumnGroup = { key: string; name: string; columns: ProbeColumn[] };
export type ProbeTableRow = { point: ComparedPoint; hit: ProbeResult; cells: (ProbeCell | null)[] };
export type ProbeTable = { groups: ProbeColumnGroup[]; rows: ProbeTableRow[] };

/**
 * Which frame a slice signature is of, whichever channel its lens picks: two
 * layers of a dataset hold the same numbers when these agree.
 */
const frameOf = (signature: string): string => {
  try {
    const { slices, ...rest } = JSON.parse(signature) as {
      intensityAxis?: string | null;
      slices?: { dim: string }[];
    };
    return JSON.stringify([rest, (slices ?? []).filter(({ dim }) => dim !== rest.intensityAxis)]);
  } catch {
    return signature;
  }
};

/** The same place in the same frame. Off by one voxel is rounding: each layer maps the hit itself. */
const readsAlike = (a: ProbeResult, b: ProbeResult) =>
  a.voxelIndex.every((index, axis) => Math.abs(index - b.voxelIndex[axis]) <= 1) &&
  frameOf(a.sliceSignature) === frameOf(b.sliceSignature);

/** Lower is better: exact, then the finest level in memory, then nothing yet. */
const coarseness = ({ provenance: { source, level } }: ProbeResult) =>
  source === "exact" ? -1 : source === "resident" ? level : Number.POSITIVE_INFINITY;

const cellOf = (readings: readonly ProbeResult[], channel: number): ProbeCell | null => {
  const held = readings.filter((probe) => probe.values.some((entry) => entry.channel === channel));
  if (held.length === 0) return null;
  const probe = held.reduce((best, one) => (coarseness(one) < coarseness(best) ? one : best));
  const value = probe.values.find((entry) => entry.channel === channel)?.value ?? null;
  if (probe.strategy === "mesh") return { text: `#${value ?? "…"}`, approximate: false, title: "Object id" };
  const { source, level } = probe.provenance;
  const text = formatProbeValue(value, probe.dtype);
  if (source === "exact" || (source === "resident" && level === 0)) {
    return { text, approximate: false, title: "Read at full resolution" };
  }
  if (source === "resident") {
    return { text, approximate: true, title: `Approximate: read from resolution level ${level}` };
  }
  return { text, approximate: true, title: "Not loaded when it was read" };
};

export const probeTable = (
  hits: readonly ProbeReading[],
  readings: readonly ProbeReading[],
  layers: readonly TableLayer[],
): ProbeTable => {
  const layerOf = new Map(layers.map((layer) => [layer.id, layer]));

  // A dataset drawn at two frames (or in two places) at once has other numbers per layer.
  const apart = new Set<string>();
  const first = new Map<string, ProbeResult>();
  for (const { point, probe } of readings) {
    const dataset = layerOf.get(probe.layerId)?.dataset;
    if (dataset === undefined) continue;
    const key = `${point.id}|${dataset}`;
    const other = first.get(key);
    if (!other) first.set(key, probe);
    else if (!readsAlike(other, probe)) apart.add(dataset);
  }
  const groupOf = (layerId: string): { key: string; name: string } => {
    const layer = layerOf.get(layerId);
    if (!layer) return { key: `layer-${layerId}`, name: "Mesh" };
    return apart.has(layer.dataset)
      ? { key: `layer-${layerId}`, name: layer.name }
      : { key: `dataset-${layer.dataset}`, name: layer.datasetName || layer.name };
  };

  const grouped = new Map<string, { name: string; readings: ProbeReading[] }>();
  for (const reading of readings) {
    const { key, name } = groupOf(reading.probe.layerId);
    const group = grouped.get(key) ?? { name, readings: [] };
    group.readings.push(reading);
    grouped.set(key, group);
  }

  const labelOf = (held: readonly ProbeReading[], channel: number, only: boolean) => {
    if (held.some(({ probe }) => probe.strategy === "mesh")) return "Object";
    const drawn = [...new Set(held.map(({ probe }) => probe.layerId))].flatMap((id) => layerOf.get(id) ?? []);
    const named = drawn.flatMap(({ labels }) => labels.filter(([index, label]) => index === channel && label));
    // A single value nobody named (a mask's id) is what its layer is.
    return named[0]?.[1] ?? (only && drawn[0]?.name ? drawn[0].name : `Ch ${channel}`);
  };

  const channelsOf = (held: readonly ProbeReading[]) =>
    [...new Set(held.flatMap(({ probe }) => probe.values.map((entry) => entry.channel)))].sort((a, b) => a - b);

  const entries = [...grouped.entries()].map(([key, { name, readings: held }]) => ({
    key,
    name,
    held,
    channels: channelsOf(held),
  }));
  return {
    groups: entries.map(({ key, name, held, channels }) => ({
      key,
      name,
      columns: channels.map((channel) => ({
        key: `${key}-${channel}`,
        label: labelOf(held, channel, channels.length === 1),
      })),
    })),
    rows: hits.map(({ point, probe }) => ({
      point,
      hit: probe,
      cells: entries.flatMap(({ held, channels }) => {
        const mine = held.filter((reading) => reading.point.id === point.id).map((reading) => reading.probe);
        return channels.map((channel) => cellOf(mine, channel));
      }),
    })),
  };
};
