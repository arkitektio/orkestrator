import { planeAtDepth, type MaskEditor, type MaskPlane, type PlaneAccess } from "../session/maskEditor";
import { capsuleVoxels, floodVolume, floodVoxels, polygonVoxels, type FloodResult, type Point2 } from "./raster";

/**
 * What each tool does to the voxels, given an open edit: the geometry of
 * `raster.ts` written through the editor's plane access. The capture
 * (`ui/MaskDesignSession.tsx`) opens and closes the edit around a gesture;
 * these only write.
 */

/**
 * The stack a plane is a slice of, for the tools that reach through it: the
 * grid axis the slices are counted along, and how many slices one voxel of
 * the plane's x is deep (the voxel's size along x over its size along depth —
 * 0.2 on a stack whose slices are five times as far apart as its pixels).
 */
export type DepthReach = { axis: number; slicesPerVoxel: number };

export type BrushOptions = {
  radius: number;
  activeId: number;
  protectOthers: boolean;
  /**
   * Paint a ball, not a disc: the brush reaches the slices within its radius,
   * as far as the stack's spacing lets it — round in the world, so on thick
   * slices a small brush still paints one slice only.
   */
  depth?: DepthReach | null;
};

/** How many slices either side of its own a brush of `radius` reaches. */
export const brushDepthReach = (radius: number, depth: DepthReach | null | undefined): number =>
  depth && depth.slicesPerVoxel > 0 ? Math.floor(Math.max(0, radius) * depth.slicesPerVoxel) : 0;

/**
 * One segment of a paint or erase stroke. Paint writes the active id, over
 * background and itself only when protecting others; erase writes background,
 * and then over the active id only.
 */
export const strokeSegment = (
  editor: MaskEditor,
  plane: MaskPlane,
  from: Point2,
  to: Point2,
  tool: "paint" | "erase",
  options: BrushOptions,
): void => {
  const { activeId, protectOthers } = options;
  const id = tool === "paint" ? activeId : 0;
  const allow = !protectOthers
    ? undefined
    : tool === "paint"
      ? (old: number) => old === 0 || old === activeId
      : (old: number) => old === activeId;
  const dab = (on: MaskPlane, radius: number) => {
    const access = editor.plane(on);
    capsuleVoxels(from, to, radius, access, (x, y) => access.write(x, y, id, allow));
  };
  dab(plane, options.radius);
  const depth = options.depth;
  const reach = brushDepthReach(options.radius, depth);
  if (!depth || reach === 0) return;
  const here = plane.fixed[depth.axis];
  const slices = editor.shape[depth.axis];
  for (let step = 1; step <= reach; step++) {
    // The ball's cross-section `step` slices away, in the plane's voxels.
    const away = step / depth.slicesPerVoxel;
    const radius = Math.sqrt(Math.max(0, options.radius * options.radius - away * away));
    if (here - step >= 0) dab(planeAtDepth(plane, depth.axis, here - step), radius);
    if (here + step < slices) dab(planeAtDepth(plane, depth.axis, here + step), radius);
  }
};

/** Fill the closed polygon with the active id (protecting others as paint does). */
export const lassoFill = (
  editor: MaskEditor,
  plane: MaskPlane,
  points: readonly Point2[],
  options: Omit<BrushOptions, "radius">,
): void => {
  const access = editor.plane(plane);
  const { activeId, protectOthers } = options;
  const allow = protectOthers ? (old: number) => old === 0 || old === activeId : undefined;
  polygonVoxels(points, access, (x, y) => access.write(x, y, activeId, allow));
};

/**
 * Most voxels one fill may take. A fresh mask is background everywhere, so a
 * click outside any closed outline would otherwise fill the whole plane.
 */
export const FILL_LIMIT = 1 << 21;

/**
 * How far from the click a fill may reach, in voxels along x and y. The flood
 * keeps a visited map of its window, so the window — not the plane, which may
 * be a 50k² mosaic — sets what it allocates (2049² bytes ≈ 4 MB). A region
 * that reaches the window's edge counts as open, like one past `FILL_LIMIT`.
 */
export const FILL_REACH = 1024;

/** Flood the region under `point` with the active id, on this plane. */
export const fillAt = (
  editor: MaskEditor,
  plane: MaskPlane,
  point: Point2,
  activeId: number,
  limit: number = FILL_LIMIT,
): FloodResult & { unchanged: boolean } => {
  const access = editor.plane(plane);
  const sx = Math.floor(point[0]);
  const sy = Math.floor(point[1]);
  const seedValue = access.read(sx, sy);
  if (seedValue === activeId) return { filled: 0, truncated: false, unchanged: true };
  const bounds = {
    minX: Math.max(0, sx - FILL_REACH),
    minY: Math.max(0, sy - FILL_REACH),
    maxX: Math.min(access.width - 1, sx + FILL_REACH),
    maxY: Math.min(access.height - 1, sy + FILL_REACH),
  };
  const result = floodVoxels(point, access.read, bounds, limit, (x, y) => access.write(x, y, activeId), {
    minX: bounds.minX > 0,
    minY: bounds.minY > 0,
    maxX: bounds.maxX < access.width - 1,
    maxY: bounds.maxY < access.height - 1,
  });
  return { ...result, unchanged: false };
};

/** The id under `point`, 0 for background or off the plane. */
export const pickAt = (editor: MaskEditor, plane: MaskPlane, point: Point2): number =>
  editor.plane(plane).read(Math.floor(point[0]), Math.floor(point[1]));

/** How far a fill through the slices may reach: along x and y, and in slices either side. */
export const VOLUME_FILL_REACH = 160;
export const VOLUME_FILL_DEPTH = 32;

/**
 * `fillAt` through the slices: the 6-connected region under `point` takes the
 * active id, on this slice and the ones it runs on into. Its window is smaller
 * than the flat fill's (the visited map is a box, not a plane); a region that
 * reaches the window's edge is open, and the caller takes the edit back.
 */
export const fillVolumeAt = (
  editor: MaskEditor,
  plane: MaskPlane,
  depthAxis: number,
  point: Point2,
  activeId: number,
  limit: number = FILL_LIMIT,
): FloodResult & { unchanged: boolean } => {
  const here = plane.fixed[depthAxis];
  const slices = editor.shape[depthAxis];
  const accesses = new Map<number, PlaneAccess>();
  const on = (z: number): PlaneAccess => {
    let access = accesses.get(z);
    if (!access) {
      access = editor.plane(planeAtDepth(plane, depthAxis, z));
      accesses.set(z, access);
    }
    return access;
  };
  const first = on(here);
  const sx = Math.floor(point[0]);
  const sy = Math.floor(point[1]);
  if (first.read(sx, sy) === activeId) return { filled: 0, truncated: false, unchanged: true };
  const bounds = {
    minX: Math.max(0, sx - VOLUME_FILL_REACH),
    minY: Math.max(0, sy - VOLUME_FILL_REACH),
    minZ: Math.max(0, here - VOLUME_FILL_DEPTH),
    maxX: Math.min(first.width - 1, sx + VOLUME_FILL_REACH),
    maxY: Math.min(first.height - 1, sy + VOLUME_FILL_REACH),
    maxZ: Math.min(slices - 1, here + VOLUME_FILL_DEPTH),
  };
  const result = floodVolume(
    [sx, sy, here],
    (x, y, z) => on(z).read(x, y),
    bounds,
    limit,
    (x, y, z) => on(z).write(x, y, activeId),
    {
      minX: bounds.minX > 0,
      minY: bounds.minY > 0,
      minZ: bounds.minZ > 0,
      maxX: bounds.maxX < first.width - 1,
      maxY: bounds.maxY < first.height - 1,
      maxZ: bounds.maxZ < slices - 1,
    },
  );
  return { ...result, unchanged: false };
};
