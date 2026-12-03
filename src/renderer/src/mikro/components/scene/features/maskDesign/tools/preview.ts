import { labelRgb } from "../render/draftColors";
import { UNLOADED_ID, type MaskEditor, type MaskPlane } from "../session/maskEditor";
import { FILL_LIMIT, FILL_REACH, type BrushOptions } from "./apply";
import { capsuleVoxels, floodVoxels, type Point2 } from "./raster";
import type { FieldPlacement, WandRegion } from "./wand";

/**
 * What a tool WOULD do where the pointer is, as an image to lay over the
 * plane: exactly the voxels it would change, in the colour they would take.
 * Pure — the editor is only read — so the preview and the tool cannot
 * disagree about which voxels a gesture touches: both run the same geometry.
 *
 * Cell `(i, j)` of a preview covers level-0 voxels
 * `[originX + i·stepX, +stepX) × [originY + j·stepY, +stepY)`.
 */
export type PreviewImage = FieldPlacement & {
  width: number;
  height: number;
  rgba: Uint8Array;
};

type Rgb = readonly [number, number, number];

/** Erase is the one destructive verb: it previews in the alert red, not an object's hue. */
const ERASE_RGB: Rgb = [0.94, 0.27, 0.27];
const WHITE: Rgb = [1, 1, 1];

const put = (rgba: Uint8Array, cell: number, rgb: Rgb, alpha: number) => {
  rgba[cell * 4] = Math.round(rgb[0] * 255);
  rgba[cell * 4 + 1] = Math.round(rgb[1] * 255);
  rgba[cell * 4 + 2] = Math.round(rgb[2] * 255);
  rgba[cell * 4 + 3] = Math.round(alpha * 255);
};

/** How strongly what WILL change shows, and the faint rest of the footprint. */
export const PREVIEW_ALPHA = 0.7;
const FOOTPRINT_ALPHA = 0.14;

/**
 * The brush's footprint at `point`: voxels the dab would change in their new
 * colour (the active object's, or erase red), the covered voxels it would
 * leave alone (protected, or already so) faintly, so the brush's shape always
 * shows.
 */
export const brushPreview = (
  editor: MaskEditor,
  plane: MaskPlane,
  point: Point2,
  tool: "paint" | "erase",
  options: BrushOptions,
): PreviewImage | null => {
  const access = editor.plane(plane);
  const r = Math.max(0, options.radius);
  const originX = Math.max(0, Math.floor(point[0] - r));
  const originY = Math.max(0, Math.floor(point[1] - r));
  const width = Math.min(access.width, Math.ceil(point[0] + r) + 1) - originX;
  const height = Math.min(access.height, Math.ceil(point[1] + r) + 1) - originY;
  if (width <= 0 || height <= 0) return null;
  const rgba = new Uint8Array(width * height * 4);
  const { activeId, protectOthers } = options;
  const colour = tool === "paint" ? labelRgb(activeId) : ERASE_RGB;
  capsuleVoxels(point, point, r, access, (x, y) => {
    const old = access.read(x, y);
    // Not loaded yet (editing): nothing will be written there.
    const allowed =
      old !== UNLOADED_ID && (!protectOthers || (tool === "paint" ? old === 0 || old === activeId : old === activeId));
    const changes = allowed && (tool === "paint" ? old !== activeId : old !== 0);
    const cell = (y - originY) * width + (x - originX);
    if (changes) put(rgba, cell, colour, PREVIEW_ALPHA);
    else put(rgba, cell, WHITE, FOOTPRINT_ALPHA);
  });
  return { originX, originY, stepX: 1, stepY: 1, width, height, rgba };
};

export type FloodPreview = { preview: PreviewImage | null; open: boolean; value: number };

/**
 * Most voxels a hover preview floods. The click may take up to `FILL_LIMIT`,
 * but flooding that many on every pointer move would stall the view (≈ 90 ms
 * on a fresh 2048² plane); past this, the preview gives up and says so.
 */
export const PREVIEW_FLOOD_LIMIT = 1 << 18;

/**
 * The connected region of the value under `point` (what a fill would cover,
 * or the object a pick would choose), coloured `rgb`. `open` when the region
 * runs past what a fill may take — the click would be refused.
 */
export const floodPreview = (
  editor: MaskEditor,
  plane: MaskPlane,
  point: Point2,
  rgb: (value: number) => Rgb | null,
  limit: number = FILL_LIMIT,
): FloodPreview => {
  const access = editor.plane(plane);
  const sx = Math.floor(point[0]);
  const sy = Math.floor(point[1]);
  if (sx < 0 || sy < 0 || sx >= access.width || sy >= access.height) return { preview: null, open: false, value: 0 };
  const value = access.read(sx, sy);
  const colour = rgb(value);
  if (!colour) return { preview: null, open: false, value };
  const bounds = {
    minX: Math.max(0, sx - FILL_REACH),
    minY: Math.max(0, sy - FILL_REACH),
    maxX: Math.min(access.width - 1, sx + FILL_REACH),
    maxY: Math.min(access.height - 1, sy + FILL_REACH),
  };
  const windowWidth = bounds.maxX - bounds.minX + 1;
  const inside = new Uint8Array(windowWidth * (bounds.maxY - bounds.minY + 1));
  let minX = sx;
  let maxX = sx;
  let minY = sy;
  let maxY = sy;
  const result = floodVoxels(
    point,
    access.read,
    bounds,
    limit,
    (x, y) => {
      inside[(y - bounds.minY) * windowWidth + (x - bounds.minX)] = 1;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    },
    {
      minX: bounds.minX > 0,
      minY: bounds.minY > 0,
      maxX: bounds.maxX < access.width - 1,
      maxY: bounds.maxY < access.height - 1,
    },
  );
  if (result.truncated) return { preview: null, open: true, value };
  const width = maxX - minX + 1;
  const height = maxY - minY + 1;
  const rgba = new Uint8Array(width * height * 4);
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      if (inside[(y - bounds.minY) * windowWidth + (x - bounds.minX)]) {
        put(rgba, (y - minY) * width + (x - minX), colour, PREVIEW_ALPHA);
      }
    }
  }
  return { preview: { originX: minX, originY: minY, stepX: 1, stepY: 1, width, height, rgba }, open: false, value };
};

/** A wand region in the active object's colour, cropped to its bounding box. */
export const wandPreview = (
  region: WandRegion,
  fieldWidth: number,
  placement: FieldPlacement,
  activeId: number,
): PreviewImage => {
  const width = region.maxX - region.minX + 1;
  const height = region.maxY - region.minY + 1;
  const rgba = new Uint8Array(width * height * 4);
  const colour = labelRgb(activeId);
  for (let j = region.minY; j <= region.maxY; j++) {
    for (let i = region.minX; i <= region.maxX; i++) {
      if (region.mask[j * fieldWidth + i]) put(rgba, (j - region.minY) * width + (i - region.minX), colour, PREVIEW_ALPHA);
    }
  }
  return {
    originX: placement.originX + region.minX * placement.stepX,
    originY: placement.originY + region.minY * placement.stepY,
    stepX: placement.stepX,
    stepY: placement.stepY,
    width,
    height,
    rgba,
  };
};
