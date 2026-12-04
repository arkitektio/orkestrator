import type { LayerState } from "../../platform/model/layerModel";

/**
 * What a slice panel copies from the 3D scope's layer of the same id: how it
 * LOOKS, never where it is.
 *
 * A layer card edits only its own scope's store, and saves only on Save
 * (`FixedShapeLayerCard`), so without this a contrast drag in the Layers tab
 * would move one panel of four. The fields are the ones the cards and the
 * render-graph editor write (`updateLayer` call sites) plus `visible`.
 *
 * What is NOT copied is the point: a layer's axes (`xAxis`…`zAxis`,
 * `renderAxes`), its affine and its pool lens are DERIVED FROM THE VIEW
 * (`viewLayer`), and a slice panel looks in another view than the 3D scope.
 * Copying the whole layer would hand an XZ panel the XY panel's lattice.
 */
export const MIRRORED_LAYER_FIELDS = [
  "visible",
  "opacity",
  "channels",
  "sources",
  "phasors",
  "climMin",
  "climMax",
  "colormap",
  "color",
  "gamma",
  "projection",
  "blend",
  "renderGraph",
  "labelRender",
  "phasorAxis",
  "renderKind",
] as const;

type Mirrored = (typeof MIRRORED_LAYER_FIELDS)[number];

/**
 * `target` with `source`'s look, or null when it already has it — by identity
 * per field, so after the first copy a follower layer shares the very objects
 * the 3D scope draws with, and an unrelated replan republishing the 3D layer
 * copies nothing.
 */
export const mirrorLayer = <L extends Partial<Record<Mirrored, unknown>>>(source: L, target: L): L | null => {
  let next: L | null = null;
  for (const key of MIRRORED_LAYER_FIELDS) {
    if (!(key in source)) continue;
    if (source[key] === target[key]) continue;
    next ??= { ...target };
    next[key] = source[key];
  }
  return next;
};

/** Every follower layer whose look differs from the 3D scope's, already mirrored. */
export const mirrorLayers = (
  sources: readonly LayerState[],
  targets: readonly LayerState[],
): LayerState[] => {
  const byId = new Map(sources.map((layer) => [layer.id, layer]));
  const changed: LayerState[] = [];
  for (const target of targets) {
    const source = byId.get(target.id);
    if (!source) continue;
    const next = mirrorLayer(source, target);
    if (next) changed.push(next);
  }
  return changed;
};
