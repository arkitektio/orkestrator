import type { MaskEditor, MaskPlane } from "../session/maskEditor";
import { capsuleVoxels, floodVoxels, polygonVoxels, type FloodResult, type Point2 } from "./raster";

/**
 * What each tool does to the voxels, given an open edit: the geometry of
 * `raster.ts` written through the editor's plane access. The capture
 * (`ui/MaskDesignSession.tsx`) opens and closes the edit around a gesture;
 * these only write.
 */

export type BrushOptions = { radius: number; activeId: number; protectOthers: boolean };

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
  const access = editor.plane(plane);
  const { activeId, protectOthers } = options;
  const id = tool === "paint" ? activeId : 0;
  const allow = !protectOthers
    ? undefined
    : tool === "paint"
      ? (old: number) => old === 0 || old === activeId
      : (old: number) => old === activeId;
  capsuleVoxels(from, to, options.radius, access, (x, y) => access.write(x, y, id, allow));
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
