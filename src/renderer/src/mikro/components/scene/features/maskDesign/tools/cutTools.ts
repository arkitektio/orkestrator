import { labelRgb } from "../render/draftColors";
import {
  brushWorldRadius,
  cutBounds,
  cutVoxels,
  inPlaneVoxelSize,
  sampleCut,
  sliceOf,
  type CutShape,
  type LatticeBounds,
  type WorldRect,
  type XY,
} from "../session/cut";
import { UNLOADED_ID, type MaskEditor, type PlaneAccess } from "../session/maskEditor";
import type { PlaneFrame } from "../session/planeMapping";
import type { BrushOptions } from "./apply";
import { PREVIEW_ALPHA, type PreviewImage } from "./preview";

/**
 * The brush, the ball and the lasso, measured in the world (`session/cut.ts`):
 * what they write, and what they preview, on any affine. `slice` is the slice
 * on screen for a stack parallel to the view, null for an oblique one.
 */

/** Read and write any voxel of the frame's stack, `(i, j, k)` in its x, y and z. Short-lived, like `plane`. */
export const stackAccess = (editor: MaskEditor, frame: PlaneFrame) => {
  const planes = new Map<number, PlaneAccess>();
  const on = (k: number) => {
    let access = planes.get(k);
    if (!access) {
      access = editor.plane(sliceOf(frame, k));
      planes.set(k, access);
    }
    return access;
  };
  return {
    read: (i: number, j: number, k: number) => on(k).read(i, j),
    write: (i: number, j: number, k: number, id: number, allow?: (old: number) => boolean) => on(k).write(i, j, id, allow),
  };
};

/** The brush's shape for a segment of a stroke: a disc on the view, or a ball through the slices. */
export const brushShape = (frame: PlaneFrame, from: XY, to: XY, options: BrushOptions): CutShape => ({
  kind: options.depth ? "ball" : "capsule",
  a: from,
  b: to,
  radius: brushWorldRadius(frame, options.radius),
});

/** The voxels a brush shape can reach: what must have loaded before it writes. */
export const brushBounds = (frame: PlaneFrame, viewZ: number, slice: number | null, at: XY, options: BrushOptions): LatticeBounds | null =>
  cutBounds(frame, viewZ, brushShape(frame, at, at, options), slice);

const allowFor = (tool: "paint" | "erase", options: Pick<BrushOptions, "activeId" | "protectOthers">) =>
  !options.protectOthers
    ? undefined
    : tool === "paint"
      ? (old: number) => old === 0 || old === options.activeId
      : (old: number) => old === options.activeId;

/** One segment of a paint or erase stroke, `from` → `to` on the view (world x, y). */
export const strokeCut = (
  editor: MaskEditor,
  frame: PlaneFrame,
  viewZ: number,
  slice: number | null,
  from: XY,
  to: XY,
  tool: "paint" | "erase",
  options: BrushOptions,
): void => {
  const id = tool === "paint" ? options.activeId : 0;
  const allow = allowFor(tool, options);
  const access = stackAccess(editor, frame);
  cutVoxels(frame, viewZ, brushShape(frame, from, to, options), slice, (i, j, k) => access.write(i, j, k, id, allow));
};

/** Fill the polygon drawn on the view (world x, y) with the active id. */
export const lassoCut = (
  editor: MaskEditor,
  frame: PlaneFrame,
  viewZ: number,
  slice: number | null,
  points: readonly XY[],
  options: Omit<BrushOptions, "radius">,
): void => {
  if (points.length < 3) return;
  const allow = allowFor("paint", options);
  const access = stackAccess(editor, frame);
  cutVoxels(frame, viewZ, { kind: "polygon", points }, slice, (i, j, k) => access.write(i, j, k, options.activeId, allow));
};

type Rgb = readonly [number, number, number];
const ERASE_RGB: Rgb = [0.94, 0.27, 0.27];
const WHITE: Rgb = [1, 1, 1];
const FOOTPRINT_ALPHA = 0.14;
/** Samples per voxel across the view in an oblique preview: enough for its edge to read. */
const OBLIQUE_SAMPLES_PER_VOXEL = 2;
/** Largest preview texture side. */
const MAX_PREVIEW_SIDE = 1024;

const put = (rgba: Uint8Array, cell: number, rgb: Rgb, alpha: number) => {
  rgba[cell * 4] = Math.round(rgb[0] * 255);
  rgba[cell * 4 + 1] = Math.round(rgb[1] * 255);
  rgba[cell * 4 + 2] = Math.round(rgb[2] * 255);
  rgba[cell * 4 + 3] = Math.round(alpha * 255);
};

/**
 * Where the brush is resting: on the slice on screen (`slice`, an image on
 * that slice, its cells voxels) or, for an oblique stack, on the view's plane
 * (an image in world units, sampled as the cut is).
 */
export type BrushPreview =
  | { kind: "slice"; slice: number; image: PreviewImage }
  | { kind: "world"; rect: WorldRect; image: { width: number; height: number; rgba: Uint8Array } };

/**
 * The brush's footprint at `point`: what the dab would change in its new
 * colour, the rest of what it covers faintly. Through the slices, only the
 * part on screen shows.
 */
export const brushCutPreview = (
  editor: MaskEditor,
  frame: PlaneFrame,
  viewZ: number,
  slice: number | null,
  point: XY,
  tool: "paint" | "erase",
  options: BrushOptions,
): BrushPreview | null => {
  const access = stackAccess(editor, frame);
  const colour = tool === "paint" ? labelRgb(options.activeId) : ERASE_RGB;
  const allow = allowFor(tool, options);
  /** What one covered voxel shows: its new colour where it changes, else the faint footprint. */
  const verdict = (i: number, j: number, k: number): boolean => {
    const old = access.read(i, j, k);
    if (old === UNLOADED_ID || (allow && !allow(old))) return false;
    return tool === "paint" ? old !== options.activeId : old !== 0;
  };
  const shape = brushShape(frame, point, point, options);

  if (slice !== null) {
    const covered: [number, number][] = [];
    cutVoxels(frame, viewZ, shape, slice, (i, j, k) => {
      if (k === slice) covered.push([i, j]);
    });
    if (covered.length === 0) return null;
    const originX = Math.min(...covered.map((c) => c[0]));
    const originY = Math.min(...covered.map((c) => c[1]));
    const width = Math.max(...covered.map((c) => c[0])) - originX + 1;
    const height = Math.max(...covered.map((c) => c[1])) - originY + 1;
    const rgba = new Uint8Array(width * height * 4);
    for (const [i, j] of covered) {
      const cell = (j - originY) * width + (i - originX);
      if (verdict(i, j, slice)) put(rgba, cell, colour, PREVIEW_ALPHA);
      else put(rgba, cell, WHITE, FOOTPRINT_ALPHA);
    }
    return { kind: "slice", slice, image: { originX, originY, stepX: 1, stepY: 1, width, height, rgba } };
  }

  // Oblique: the voxels it covers, then the view sampled over them.
  const covered = new Map<string, boolean>();
  cutVoxels(frame, viewZ, shape, null, (i, j, k) => covered.set(`${i},${j},${k}`, verdict(i, j, k)));
  if (covered.size === 0) return null;
  const radius = shape.kind === "polygon" ? 0 : shape.radius;
  const pad = inPlaneVoxelSize(frame);
  const rect: WorldRect = {
    x: point[0] - radius - pad,
    y: point[1] - radius - pad,
    width: 2 * (radius + pad),
    height: 2 * (radius + pad),
  };
  const side = Math.min(MAX_PREVIEW_SIDE, Math.max(1, Math.ceil((rect.width / pad) * OBLIQUE_SAMPLES_PER_VOXEL)));
  const states = new Map<string, number>();
  const NONE = 0;
  const KEEP = 1;
  const CHANGE = 2;
  const ids = sampleCut(frame, viewZ, rect, side, side, (i, j, k) => {
    const key = `${i},${j},${k}`;
    let state = states.get(key);
    if (state === undefined) {
      const changes = covered.get(key);
      state = changes === undefined ? NONE : changes ? CHANGE : KEEP;
      states.set(key, state);
    }
    return state;
  });
  const rgba = new Uint8Array(side * side * 4);
  ids.forEach((state, cell) => {
    if (state === CHANGE) put(rgba, cell, colour, PREVIEW_ALPHA);
    else if (state === KEEP) put(rgba, cell, WHITE, FOOTPRINT_ALPHA);
  });
  return { kind: "world", rect, image: { width: side, height: side, rgba } };
};
