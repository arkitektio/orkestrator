import type { MaskEditor, MaskPlane } from "../session/maskEditor";

/**
 * The magic wand: grow a region from a click over the IMAGE, by a metric in
 * the path enhancers' vocabulary (`features/annotations/enhancers/paths/
 * vectorTrace/traceCost.ts`): how far a voxel's intensity is from the seed's
 * (Similar, or one-sided — Brighter / Darker, the enhancers' Invert), plus how
 * strong an edge it sits on (Edges). A voxel joins when that cost is within
 * the tolerance and it touches the region (4-connected).
 *
 * Like the trace cost, both terms are normalised over the WINDOW that was
 * read, not over the layer's data range: a wand is a local question. Voxels
 * nothing could be read for (`NaN`) never join.
 *
 * Pure: values in, a region bitmap out. The window and its level are the
 * session's (`session/wandImage.ts`); writing the region is `wandWrite`.
 */

export type WandMetric = "similar" | "bright" | "dark";

export type WandOptions = {
  metric: WandMetric;
  /** How much cost a voxel may carry and still join, in units of the window's range. */
  tolerance: number;
  /** Weight of the edge term: 0 ignores edges, 1 stops at the window's strongest. */
  edges: number;
  /** Close holes the region surrounds (noise inside a cell, a dark nucleus). */
  fillHoles: boolean;
};

export const DEFAULT_WAND_OPTIONS: WandOptions = {
  metric: "similar",
  tolerance: 0.15,
  edges: 0.5,
  fillHoles: true,
};

/** Box-blur passes before the metric reads the values: microscopy noise makes ragged regions. */
export const DEFAULT_WAND_SMOOTH = 1;

/** The window's values made ready for the metric: smoothed, with the edge field and both scales. */
export type WandField = {
  width: number;
  height: number;
  values: Float32Array;
  gradient: Float32Array;
  /** Intensity range the distance term is measured in (robust: p1..p99). */
  range: number;
  /** Gradient magnitude the edge term is measured in (p99). */
  gradientScale: number;
};

/**
 * One 3×3 box-blur pass that ignores `NaN` (and keeps it where it was):
 * separable — a horizontal then a vertical sum of values and of counts.
 */
const blur = (values: Float32Array, width: number, height: number): Float32Array => {
  const n = values.length;
  const rowSum = new Float32Array(n);
  const rowCount = new Uint8Array(n);
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      let sum = 0;
      let count = 0;
      for (let xx = x - 1; xx <= x + 1; xx++) {
        if (xx < 0 || xx >= width) continue;
        const value = values[row + xx];
        if (value === value) {
          sum += value;
          count++;
        }
      }
      rowSum[row + x] = sum;
      rowCount[row + x] = count;
    }
  }
  const out = new Float32Array(n);
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const at = row + x;
      const own = values[at];
      if (own !== own) {
        out[at] = NaN;
        continue;
      }
      let sum = rowSum[at];
      let count = rowCount[at];
      if (y > 0) {
        sum += rowSum[at - width];
        count += rowCount[at - width];
      }
      if (y < height - 1) {
        sum += rowSum[at + width];
        count += rowCount[at + width];
      }
      out[at] = sum / count;
    }
  }
  return out;
};

/** Quantiles of the finite values, from one strided subsample sorted once (exact enough for a scale). */
const quantiles = (values: Float32Array, qs: readonly number[]): number[] => {
  const stride = Math.max(1, Math.floor(values.length / 32768));
  const sample = new Float32Array(Math.ceil(values.length / stride));
  let count = 0;
  for (let index = 0; index < values.length; index += stride) {
    const value = values[index];
    if (value === value && value !== Infinity && value !== -Infinity) sample[count++] = value;
  }
  if (count === 0) return qs.map(() => 0);
  const sorted = sample.subarray(0, count).sort();
  return qs.map((q) => sorted[Math.min(count - 1, Math.max(0, Math.round(q * (count - 1))))]);
};

export const prepareWandField = (raw: Float32Array, width: number, height: number, smooth: number): WandField => {
  let values = raw;
  for (let pass = 0; pass < smooth; pass++) values = blur(values, width, height);
  const gradient = new Float32Array(values.length);
  for (let y = 0; y < height; y++) {
    const up = (y > 0 ? y - 1 : y) * width;
    const down = (y < height - 1 ? y + 1 : y) * width;
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const left = x > 0 ? x - 1 : x;
      const right = x < width - 1 ? x + 1 : x;
      const gx = (values[row + right] - values[row + left]) / 2;
      const gy = (values[down + x] - values[up + x]) / 2;
      const magnitude = Math.sqrt(gx * gx + gy * gy);
      // A neighbour that was not read makes the gradient unknown, not huge.
      gradient[row + x] = magnitude === magnitude ? magnitude : 0;
    }
  }
  const [low, high] = quantiles(values, [0.01, 0.99]);
  const range = high - low;
  return {
    width,
    height,
    values,
    gradient,
    range: range > 0 ? range : 1,
    gradientScale: Math.max(quantiles(gradient, [0.99])[0], 1e-12),
  };
};

export type WandRegion = {
  /** 1 where the region is, row-major over the field. */
  mask: Uint8Array;
  count: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  /** The region reached the window's edge, so it may go on past it. */
  touchesEdge: boolean;
};

/** Grow the region from cell `seed` (field coordinates). Null when the seed has no value. */
export const growWandRegion = (field: WandField, seed: readonly [number, number], options: WandOptions): WandRegion | null => {
  const { width, height, values, gradient } = field;
  const sx = Math.floor(seed[0]);
  const sy = Math.floor(seed[1]);
  if (sx < 0 || sy < 0 || sx >= width || sy >= height) return null;
  const seedValue = values[sy * width + sx];
  if (!Number.isFinite(seedValue)) return null;

  const tolerance = Math.max(0, options.tolerance);
  const edgeWeight = Math.max(0, options.edges) / field.gradientScale;
  const invRange = 1 / field.range;
  const joins = (index: number): boolean => {
    const value = values[index];
    if (!Number.isFinite(value)) return false;
    const difference =
      options.metric === "similar"
        ? Math.abs(value - seedValue)
        : options.metric === "bright"
          ? Math.max(0, seedValue - value)
          : Math.max(0, value - seedValue);
    return difference * invRange + gradient[index] * edgeWeight <= tolerance;
  };

  const mask = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;
  const seedIndex = sy * width + sx;
  // The seed always belongs: the click says "this one", whatever edge it is on.
  mask[seedIndex] = 1;
  queue[tail++] = seedIndex;
  let count = 1;
  let minX = sx;
  let maxX = sx;
  let minY = sy;
  let maxY = sy;
  const visit = (index: number) => {
    if (mask[index] || !joins(index)) return;
    mask[index] = 1;
    queue[tail++] = index;
  };
  while (head < tail) {
    const index = queue[head++];
    const x = index % width;
    const y = (index - x) / width;
    if (x > 0) visit(index - 1);
    if (x < width - 1) visit(index + 1);
    if (y > 0) visit(index - width);
    if (y < height - 1) visit(index + width);
  }
  count = tail;
  for (let k = 0; k < tail; k++) {
    const index = queue[k];
    const x = index % width;
    const y = (index - x) / width;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }

  if (options.fillHoles) count += fillHoles(mask, width, height, minX, minY, maxX, maxY);
  const touchesEdge = minX === 0 || minY === 0 || maxX === width - 1 || maxY === height - 1;
  return { mask, count, minX, minY, maxX, maxY, touchesEdge };
};

/**
 * Close what the region surrounds, within its bounding box: everything the
 * outside cannot reach from the box's rim without crossing the region.
 * Returns how many cells were added.
 */
const fillHoles = (mask: Uint8Array, width: number, _height: number, minX: number, minY: number, maxX: number, maxY: number): number => {
  const boxWidth = maxX - minX + 1;
  const boxHeight = maxY - minY + 1;
  if (boxWidth < 3 || boxHeight < 3) return 0;
  const outside = new Uint8Array(boxWidth * boxHeight);
  const queue = new Int32Array(boxWidth * boxHeight);
  let tail = 0;
  const seed = (bx: number, by: number) => {
    const local = by * boxWidth + bx;
    if (outside[local] || mask[(minY + by) * width + (minX + bx)]) return;
    outside[local] = 1;
    queue[tail++] = local;
  };
  for (let bx = 0; bx < boxWidth; bx++) {
    seed(bx, 0);
    seed(bx, boxHeight - 1);
  }
  for (let by = 0; by < boxHeight; by++) {
    seed(0, by);
    seed(boxWidth - 1, by);
  }
  for (let head = 0; head < tail; head++) {
    const local = queue[head];
    const bx = local % boxWidth;
    const by = (local - bx) / boxWidth;
    if (bx > 0) seed(bx - 1, by);
    if (bx < boxWidth - 1) seed(bx + 1, by);
    if (by > 0) seed(bx, by - 1);
    if (by < boxHeight - 1) seed(bx, by + 1);
  }
  let added = 0;
  for (let by = 0; by < boxHeight; by++) {
    for (let bx = 0; bx < boxWidth; bx++) {
      const index = (minY + by) * width + (minX + bx);
      if (!outside[by * boxWidth + bx] && !mask[index]) {
        mask[index] = 1;
        added++;
      }
    }
  }
  return added;
};

/**
 * Where a field sits on the mask's level-0 plane: cell `(i, j)` covers voxels
 * `[originX + i·stepX, +stepX) × [originY + j·stepY, +stepY)`. A wand read at a
 * coarser level has steps above 1; its region is written block by block.
 */
export type FieldPlacement = { originX: number; originY: number; stepX: number; stepY: number };

/** Write a region into an open edit: the active id, protecting others as paint does. */
export const wandWrite = (
  editor: MaskEditor,
  plane: MaskPlane,
  region: WandRegion,
  field: Pick<WandField, "width">,
  placement: FieldPlacement,
  options: { activeId: number; protectOthers: boolean },
): void => {
  const access = editor.plane(plane);
  const { activeId, protectOthers } = options;
  const allow = protectOthers ? (old: number) => old === 0 || old === activeId : undefined;
  const { originX, originY, stepX, stepY } = placement;
  for (let j = region.minY; j <= region.maxY; j++) {
    for (let i = region.minX; i <= region.maxX; i++) {
      if (!region.mask[j * field.width + i]) continue;
      const x0 = originX + i * stepX;
      const y0 = originY + j * stepY;
      for (let y = y0; y < y0 + stepY; y++) for (let x = x0; x < x0 + stepX; x++) access.write(x, y, activeId, allow);
    }
  }
};
