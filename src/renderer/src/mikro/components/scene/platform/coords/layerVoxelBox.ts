import type * as THREE from "three";
import { cropBoxToVoxelAabb, type CropBox, type CropVec3, type CropVoxelBox } from "./cropBox";

/**
 * What a lens keeps of its dataset's level-0 grid, in the frame every raster
 * layer renders in (`composeLayerAffine`: the dataset's grid, not the lens').
 *
 * A lens' spatial slices do not move its data: the bricks address the whole
 * store, and the slices only clip it. Every box that bounds a layer (planner,
 * shader, view range, camera fit, z range) asks here, so they agree.
 */
type Slice = { axis: string; start?: number | null; stop?: number | null };

export type VoxelBoxLayer = {
  xAxis?: string | null;
  yAxis?: string | null;
  zAxis?: string | null;
  lens: {
    /** A selection never drops or reorders an axis: these are the dataset's. */
    axisNames: readonly string[];
    shape: readonly number[];
    slices?: readonly Slice[] | null;
    dataset?: { shape?: readonly number[] | null } | null;
  };
};

const span = (layer: VoxelBoxLayer, axis: string | null | undefined) => {
  if (!axis) return null;
  const { axisNames, shape, slices, dataset } = layer.lens;
  const position = axisNames.indexOf(axis);
  if (position === -1) return null;
  const slice = slices?.find((candidate) => candidate.axis === axis);
  const start = Math.max(0, slice?.start ?? 0);
  const stop = Math.max(start, slice?.stop ?? start + (shape[position] ?? 0));
  const extent = dataset?.shape?.[position] ?? stop;
  return { start: Math.min(start, extent), stop: Math.min(stop, extent), extent };
};

const renderAxes = (layer: VoxelBoxLayer) => [layer.xAxis, layer.yAxis, layer.zAxis] as const;

/** The level-0 voxels the layer draws along x, y, z: `[start, stop]`; `[0, 0]` on an axis it does not render. */
export const layerVoxelBox = (layer: VoxelBoxLayer): CropVoxelBox => {
  const min: CropVec3 = [0, 0, 0];
  const max: CropVec3 = [0, 0, 0];
  renderAxes(layer).forEach((axis, k) => {
    const s = span(layer, axis);
    if (s) {
      min[k] = s.start;
      max[k] = s.stop;
    }
  });
  return { min, max };
};

/** The dataset grid's extent along x, y, z, the frame the layer is placed in; 0 on an axis it does not render. */
export const layerGridShape = (layer: VoxelBoxLayer): CropVec3 => {
  const out: CropVec3 = [0, 0, 0];
  renderAxes(layer).forEach((axis, k) => {
    out[k] = span(layer, axis)?.extent ?? 0;
  });
  return out;
};

/** The lens' spatial slices as a clip: unbounded on a whole axis, null when no axis is cut. */
export const lensSpatialClip = (layer: VoxelBoxLayer): CropVoxelBox | null => {
  const min: CropVec3 = [-Infinity, -Infinity, -Infinity];
  const max: CropVec3 = [Infinity, Infinity, Infinity];
  let cut = false;
  renderAxes(layer).forEach((axis, k) => {
    const s = span(layer, axis);
    if (!s || (s.start <= 0 && s.stop >= s.extent)) return;
    min[k] = s.start;
    max[k] = s.stop;
    cut = true;
  });
  return cut ? { min, max } : null;
};

/**
 * A layer's clip in level-0 voxels: the crop box's share of `[0, shape]`, within
 * what its lens keeps. Null: nothing clips it. "outside": nothing of it is drawn.
 */
export const layerClipBox = (
  crop: CropBox | null,
  worldToVoxel: THREE.Matrix4,
  shape: readonly [number, number, number],
  lens: CropVoxelBox | null,
): CropVoxelBox | "outside" | null => {
  const box = crop ? cropBoxToVoxelAabb(crop, worldToVoxel, shape) : null;
  if (crop && !box) return "outside";
  if (!lens) return box;
  const base = box ?? { min: [0, 0, 0] as CropVec3, max: [shape[0], shape[1], shape[2]] as CropVec3 };
  const min = [0, 1, 2].map((k) => Math.max(base.min[k], lens.min[k])) as CropVec3;
  const max = [0, 1, 2].map((k) => Math.min(base.max[k], lens.max[k])) as CropVec3;
  for (let k = 0; k < 3; k++) {
    if (shape[k] > 0 ? min[k] >= max[k] : min[k] > max[k]) return "outside";
  }
  return { min, max };
};
