import type { AxisCoords } from "@/mikro/lib/coords/axisPath";
import { selectionsFor } from "../../platform/model/worldSelections";
import { layerDisplayLabel } from "../../platform/layerui/layerIdentity";
import { probeAxisCoords } from "../../platform/probe/probeCoords";
import {
  LIVE_PROBE_COLOR,
  isSameProbePoint,
  probePointColor,
  type ProbePoint,
} from "../../platform/probe/probePoints";
import type { ProbeResult } from "../../platform/probe/probeTypes";
import type { LayerState } from "../../platform/stores/sceneStore";

/**
 * What the Inspect tab says of how things were recorded, sorted out: a section
 * per DATASET, since four layers drawing one image share its recording, and in
 * it one look per layer (at what is on screen) or per layer and probed place.
 */

/** A probed place: a pinned point, or the live probe. */
export type ProbedPlace = { id: string; name: string; color: string };

/** One layer looked at: at a probed place, or (`place` null) at what it is showing. */
export type Look = {
  layer: LayerState;
  place: ProbedPlace | null;
  /** The place, in the dataset's own axes. Null with `place`. */
  coords: AxisCoords | null;
  /** Where the layer's sliders stand, for what it is showing. */
  dimSelections: Readonly<Record<string, number>>;
};

export type RecordedSection = { datasetId: string; layers: LayerState[]; looks: Look[] };

type Sliders = Parameters<typeof selectionsFor>[0];

type Probed = {
  points: readonly ProbePoint[];
  /** The live probe's hit, and what every visible layer holds there. */
  live: ProbeResult | null;
  liveInfo: readonly ProbeResult[];
};

const probedLooks = (
  layers: readonly LayerState[],
  { points, live, liveInfo }: Probed,
  sliders: Sliders,
): Look[] => {
  const byId = new Map(layers.map((layer) => [layer.id, layer]));
  const looks: Look[] = [];
  const look = (place: ProbedPlace, layerId: string, coords: AxisCoords | null | undefined) => {
    const layer = byId.get(layerId);
    if (layer && coords) looks.push({ layer, place, coords, dimSelections: {} });
  };

  for (const point of points) {
    const place = { id: point.id, name: String(point.index), color: probePointColor(point.index) };
    // The hit first; what else was read there was frozen at the click as well.
    look(place, point.probe.layerId, point.coords);
    for (const { probe, coords } of point.readings) {
      if (probe.layerId !== point.probe.layerId) look(place, probe.layerId, coords);
    }
  }

  // Left out while it rests on a pinned place: that point already speaks for it.
  if (live && live.strategy !== "mesh" && !points.some((point) => isSameProbePoint(point.probe, live))) {
    const place = { id: "live", name: "live", color: LIVE_PROBE_COLOR };
    const others = liveInfo.filter((reading) => reading.layerId !== live.layerId);
    for (const { layerId, voxelIndex } of [live, ...others]) {
      const layer = byId.get(layerId);
      // The frame on screen for THIS layer: a world-timed dim has no scene-wide index.
      if (layer) look(place, layerId, probeAxisCoords(layer, voxelIndex, selectionsFor(sliders, layerId)));
    }
  }
  return looks;
};

/**
 * The sections, the selected layer's first, then the data layer's, then in the
 * scene's order. While a place is probed they are of the layers that reach it;
 * otherwise of every visible layer.
 */
export const recordedSections = ({
  layers,
  probed,
  sliders,
  selectedLayerId,
  dataLayerId,
}: {
  layers: readonly LayerState[];
  probed: Probed;
  sliders: Sliders;
  selectedLayerId: string | null;
  dataLayerId: string | null;
}): RecordedSection[] => {
  const atPlaces = probedLooks(layers, probed, sliders);
  const looks =
    atPlaces.length > 0
      ? atPlaces
      : layers
          .filter((layer) => layer.visible !== false)
          .map((layer): Look => ({
            layer,
            place: null,
            coords: null,
            dimSelections: selectionsFor(sliders, layer.id),
          }));

  const sections = new Map<string, RecordedSection>();
  for (const layer of layers) {
    const mine = looks.filter((look) => look.layer.id === layer.id);
    if (mine.length === 0) continue;
    const datasetId = layer.lens.dataset.id;
    const section = sections.get(datasetId) ?? { datasetId, layers: [], looks: [] };
    section.layers.push(layer);
    section.looks.push(...mine);
    sections.set(datasetId, section);
  }
  const rank = ({ layers: held }: RecordedSection) =>
    held.some(({ id }) => id === selectedLayerId) ? 0 : held.some(({ id }) => id === dataLayerId) ? 1 : 2;
  return [...sections.values()].sort((a, b) => rank(a) - rank(b));
};

const drawnOf = ({ channels, phasors }: LayerState) =>
  [...channels, ...phasors].flatMap((node) => (node.visible ? [node.intensityIndex] : [])).join();

/** Whether two states of a layer are recorded alike: a contrast or colour edit changes nothing here. */
const isRecordedAlike = (a: LayerState, b: LayerState) =>
  a === b ||
  (a.id === b.id &&
    a.visible === b.visible &&
    a.lens === b.lens &&
    a.renderAxes === b.renderAxes &&
    a.intensityAxis === b.intensityAxis &&
    a.phasorAxis === b.phasorAxis &&
    layerDisplayLabel(a) === layerDisplayLabel(b) &&
    drawnOf(a) === drawnOf(b));

/**
 * A selector of the scene's layers that answers with the SAME array until one
 * of them is recorded or shown another way, so a contrast drag (a new layer
 * per tick) re-renders nothing. It remembers: one per component.
 */
export const createRecordedLayersSelector = () => {
  let held: readonly LayerState[] = [];
  return ({ layers }: { layers: readonly LayerState[] }) => {
    const alike = layers.length === held.length && layers.every((layer, index) => isRecordedAlike(layer, held[index]));
    if (!alike) held = layers;
    return held;
  };
};
