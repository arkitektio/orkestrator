import * as THREE from "three";

import { buildSliceMap, resolveFixedDimIndex } from "../../../platform/coords/selection";
import { affineToMatrix4, voxelWorldSizeOf } from "../../../platform/coords/worldTransform";
import type { LayerState } from "../../../platform/model/layerModel";
import { maskGridFromImage, type GridAxis, type MaskGrid } from "../grid/maskGrid";
import type { DepthReach } from "../tools/apply";
import { isFrameOblique } from "./cut";
import type { MaskPlane } from "./maskEditor";

/**
 * Where the mask designer meets the scene: the grid a new mask gets from the
 * image layer it is drawn on, and how a world point on the flat view becomes
 * a voxel of that grid.
 *
 * The layer's affine maps the corner-anchored LATTICE of the dataset's
 * level-0 grid to world (`composeLatticeAffine`); a lens' spatial slices only
 * clip that grid, they do not shift it (`platform/coords/layerVoxelBox.ts`).
 * So the inverse affine gives dataset voxels directly, which are mask voxels:
 * the mask keeps the image's grid on every axis it shares.
 */

export type LayerGridSource = Pick<LayerState, "xAxis" | "yAxis" | "zAxis" | "lens">;

export type MaskGridForLayer = { grid: MaskGrid } | { refusal: string };

export const maskGridForLayer = (layer: LayerGridSource): MaskGridForLayer => {
  const dataset = layer.lens.dataset;
  if (!layer.xAxis || !layer.yAxis) return { refusal: "This layer has no x and y axis to draw on." };
  const types = new Map(
    (layer.lens.coordinateSystem?.axes ?? []).map((axis) => [axis.name, axis.type as string] as const),
  );
  const axes: GridAxis[] = dataset.axisNames.map((name) => ({ name, type: types.get(name) ?? "UNKNOWN" }));
  const byLevel = new Map<number, (typeof dataset.dataArrays)[number]>();
  for (const array of dataset.dataArrays) if (!byLevel.has(array.level)) byLevel.set(array.level, array);
  const arrays = [...byLevel.values()].sort((a, b) => a.level - b.level);
  if (arrays.length === 0 || arrays[0].level !== 0) return { refusal: "The image has no full-resolution array." };
  const chunks = arrays[0].chunkShape ?? arrays[0].shape.map(() => 256);
  try {
    const grid = maskGridFromImage({ axes, levelShapes: arrays.map((array) => array.shape), chunks });
    const names = grid.axes.map((axis) => axis.name);
    if (!names.includes(layer.xAxis) || !names.includes(layer.yAxis)) {
      return { refusal: "The layer's screen axes are not spatial axes of the image." };
    }
    return { grid };
  } catch (reason) {
    return { refusal: reason instanceof Error ? reason.message : "The image's axes cannot hold a mask." };
  }
};

export type PlaneFrame = {
  grid: MaskGrid;
  latticeToWorld: THREE.Matrix4;
  worldToLattice: THREE.Matrix4;
  xAxis: number;
  yAxis: number;
  zAxis: number | null;
  /** Level-0 voxel of every grid axis that is not on screen (t, an unrendered z). */
  fixed: number[];
};

/**
 * The frame a gesture on `layer` paints through: screen axes → grid axes, the
 * affine both ways, and the index of every other axis — resolved exactly as
 * the brick pools resolve it (scene-wide selection clamped, else the lens'
 * collapsed default), so the mask is painted on the slice on screen.
 */
export const planeFrame = (
  layer: Pick<LayerState, "xAxis" | "yAxis" | "zAxis" | "lens" | "affineMatrix">,
  grid: MaskGrid,
  dimSelections: Readonly<Record<string, number>>,
): PlaneFrame | null => {
  const names = grid.axes.map((axis) => axis.name);
  const xAxis = layer.xAxis ? names.indexOf(layer.xAxis) : -1;
  const yAxis = layer.yAxis ? names.indexOf(layer.yAxis) : -1;
  if (xAxis < 0 || yAxis < 0) return null;
  const zIndex = layer.zAxis ? names.indexOf(layer.zAxis) : -1;
  const zAxis = zIndex >= 0 ? zIndex : null;
  const sliceMap = buildSliceMap(layer.lens.slices);
  const shape = grid.levels[0].shape;
  const fixed = names.map((name, axis) =>
    axis === xAxis || axis === yAxis || axis === zAxis
      ? 0
      : resolveFixedDimIndex(sliceMap[name], dimSelections[name], shape[axis]),
  );
  const latticeToWorld = affineToMatrix4(layer.affineMatrix);
  return { grid, latticeToWorld, worldToLattice: latticeToWorld.clone().invert(), xAxis, yAxis, zAxis, fixed };
};

const scratch = new THREE.Vector3();

/**
 * The plane the flat view draws for this layer at world z `currentZ`, or null
 * when the slider is past its stack (the layer is not drawn then either).
 * The slice is the brick planner's, to the letter (`features/bricks/octree/
 * nodePlanning.ts`, "2D slab selection"): the lattice z of the world point
 * `(0, 0, currentZ)`, floored — so the mask is painted on the slice on screen.
 */
export const planeOnSlice = (frame: PlaneFrame, currentZ: number): MaskPlane | null => {
  const fixed = [...frame.fixed];
  if (frame.zAxis !== null) {
    const z = Math.floor(scratch.set(0, 0, currentZ).applyMatrix4(frame.worldToLattice).z);
    if (z < 0 || z >= frame.grid.levels[0].shape[frame.zAxis]) return null;
    fixed[frame.zAxis] = z;
  }
  return { xAxis: frame.xAxis, yAxis: frame.yAxis, fixed };
};

/**
 * A world point on the flat view → the plane on screen and the point's
 * lattice position in it (floats: voxel `(i, j)` is `[i, i + 1) × [j, j + 1)`).
 * On an oblique stack (the view cuts it, `isFrameOblique`) the slice is the
 * one the point itself lies in: no one slice is on screen there.
 */
export const planeAtWorld = (
  frame: PlaneFrame,
  world: THREE.Vector3,
  currentZ: number,
): { plane: MaskPlane; point: [number, number] } | null => {
  if (frame.zAxis !== null && isFrameOblique(frame)) {
    const local = scratch.copy(world).applyMatrix4(frame.worldToLattice);
    const z = Math.floor(local.z);
    if (z < 0 || z >= frame.grid.levels[0].shape[frame.zAxis]) return null;
    const fixed = [...frame.fixed];
    fixed[frame.zAxis] = z;
    return { plane: { xAxis: frame.xAxis, yAxis: frame.yAxis, fixed }, point: [local.x, local.y] };
  }
  const plane = planeOnSlice(frame, currentZ);
  if (!plane) return null;
  const local = scratch.copy(world).applyMatrix4(frame.worldToLattice);
  return { plane, point: [local.x, local.y] };
};

/**
 * Which slice the plane tools stay on at world z `currentZ`: the slice on
 * screen for a stack parallel to the view (`planeOnSlice`), 0 for a flat
 * image, null for an oblique stack (the view cuts it; the tools follow the
 * cut, `session/cut.ts`). `off` when the view is past the stack.
 */
export const sliceOnScreen = (frame: PlaneFrame, currentZ: number): number | null | "off" => {
  if (frame.zAxis === null) return 0;
  if (isFrameOblique(frame)) return null;
  const plane = planeOnSlice(frame, currentZ);
  return plane ? plane.fixed[frame.zAxis] : "off";
};

/**
 * What a frame is built from, as one string: a layer object is replaced on
 * every contrast tick, and a frame rebuilt with it would redraw the draft.
 */
export const planeFrameKey = (
  layer: Pick<LayerState, "xAxis" | "yAxis" | "zAxis" | "lens" | "affineMatrix">,
  dimSelections: Readonly<Record<string, number>>,
): string =>
  JSON.stringify([
    layer.xAxis,
    layer.yAxis,
    layer.zAxis,
    layer.affineMatrix,
    layer.lens.slices,
    layer.lens.axisNames.map((axis) => dimSelections[axis] ?? null),
  ]);

/** Lattice z a plane's quads and previews sit at: the slice's centre (a flat image: 0). */
export const latticeZOf = (frame: PlaneFrame, plane: MaskPlane): number =>
  frame.zAxis === null ? 0 : plane.fixed[frame.zAxis] + 0.5;

/** The same plane: a stroke stays on the slice it started on. */
export const samePlane = (a: MaskPlane, b: MaskPlane): boolean =>
  a.xAxis === b.xAxis && a.yAxis === b.yAxis && a.fixed.every((value, axis) => value === b.fixed[axis]);

/** Which lattice slot (x, y, z of the layer's affine) a grid axis is, or -1 when it is not drawn. */
const slotOf = (frame: PlaneFrame, axis: number): number =>
  axis === frame.xAxis ? 0 : axis === frame.yAxis ? 1 : axis === frame.zAxis ? 2 : -1;

const quadScratch = new THREE.Matrix4();

/**
 * Lattice placement of a unit quad over `width` x `height` voxels of `plane`
 * from `(originX, originY)`, at the middle of its slice. For the plane the
 * frame's own view draws this is a translation and a scale; for any other
 * plane of the grid (a 3D view showing where the XZ and YZ planes cut the
 * mask) the quad's sides run along that plane's axes instead. Null when the
 * plane lies along an axis the frame does not draw. The result is a scratch.
 */
export const planeQuadMatrix = (
  frame: PlaneFrame,
  plane: MaskPlane,
  originX: number,
  originY: number,
  width: number,
  height: number,
): THREE.Matrix4 | null => {
  const u = slotOf(frame, plane.xAxis);
  const v = slotOf(frame, plane.yAxis);
  if (u < 0 || v < 0 || u === v) return null;
  const n = 3 - u - v;
  const normalAxis = [frame.xAxis, frame.yAxis, frame.zAxis][n];
  const elements = quadScratch.identity().elements;
  // Column-major: the quad's x, its y, its normal, then where its centre is.
  elements.fill(0);
  elements[u] = width;
  elements[4 + v] = height;
  elements[8 + n] = 1;
  elements[12 + u] = originX + width / 2;
  elements[12 + v] = originY + height / 2;
  elements[12 + n] = normalAxis === null || normalAxis === undefined ? 0 : plane.fixed[normalAxis] + 0.5;
  elements[15] = 1;
  return quadScratch;
};

/**
 * The planes of the grid through a world point, one per drawn axis held: what
 * a 3D view shows of a mask being drawn on slices. Empty for a flat image.
 */
export const planesThroughWorld = (frame: PlaneFrame, world: readonly [number, number, number]): MaskPlane[] => {
  if (frame.zAxis === null) return [];
  const lattice = scratch.set(world[0], world[1], world[2]).applyMatrix4(frame.worldToLattice);
  const index = [Math.floor(lattice.x), Math.floor(lattice.y), Math.floor(lattice.z)];
  const axes = [frame.xAxis, frame.yAxis, frame.zAxis];
  const shape = frame.grid.levels[0].shape;
  const planes: MaskPlane[] = [];
  for (let n = 0; n < 3; n++) {
    if (!(index[n] >= 0 && index[n] < shape[axes[n]])) continue;
    const [a, b] = [0, 1, 2].filter((slot) => slot !== n);
    const fixed = [...frame.fixed];
    fixed[axes[n]] = index[n];
    planes.push({ xAxis: axes[a], yAxis: axes[b], fixed });
  }
  return planes;
};

/**
 * The stack `frame`'s plane is a slice of, as the tools that reach through it
 * need it (`tools/apply.ts`): the depth axis, and how many slices deep one
 * voxel of the plane's x is in the world. Null for a flat image.
 */
export const depthReachOf = (frame: PlaneFrame): DepthReach | null => {
  if (frame.zAxis === null) return null;
  const size = voxelWorldSizeOf(frame.latticeToWorld);
  return { axis: frame.zAxis, slicesPerVoxel: size[2] > 0 ? size[0] / size[2] : 1 };
};
