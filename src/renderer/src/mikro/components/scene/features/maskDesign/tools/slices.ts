import { chunkStrides, parseChunkKey } from "../grid/chunks";
import { chunksOnPlane, planeAtDepth, type MaskEditor, type MaskPlane, type PlaneRect } from "../session/maskEditor";

/**
 * Work across slices, for one object: where it is drawn along the depth axis,
 * its shape on a slice, a copy of that shape onto another slice, and the
 * slices BETWEEN two drawn ones filled in.
 *
 * All of it reads what the session HOLDS — its own chunks and the base's
 * loaded ones — never the whole mask: an object's slices in chunks that were
 * never on screen are not found, which is what "the slices I drew" means.
 *
 * Planning (which slices, which voxels) is apart from writing, so the caller
 * can ask whether the chunks a write reaches have loaded before any of it is
 * written (`MaskEditor.missing`).
 */

/** One object's voxels on a plane: a bit per voxel of its bounding box. */
export type PlaneBitmap = {
  minX: number;
  minY: number;
  width: number;
  height: number;
  bits: Uint8Array;
};

export const bitmapRect = (bitmap: PlaneBitmap): PlaneRect => ({
  minX: bitmap.minX,
  minY: bitmap.minY,
  maxX: bitmap.minX + bitmap.width - 1,
  maxY: bitmap.minY + bitmap.height - 1,
});

/** The voxels of `plane` that read as `id`, or null when there are none in what the session holds. */
export const objectOnPlane = (editor: MaskEditor, plane: MaskPlane, id: number): PlaneBitmap | null => {
  const target = editor.mapId(id);
  if (target === 0) return null;
  const { chunks } = editor.grid;
  const strides = chunkStrides(chunks);
  const { xAxis, yAxis } = plane;
  const xs: number[] = [];
  const ys: number[] = [];
  for (const key of chunksOnPlane(editor, plane)) {
    const buffer = editor.chunk(key);
    if (!buffer) continue;
    const coord = parseChunkKey(key);
    let base = 0;
    plane.fixed.forEach((value, axis) => {
      if (axis === xAxis || axis === yAxis) return;
      base += (value - coord[axis] * chunks[axis]) * strides[axis];
    });
    const originX = coord[xAxis] * chunks[xAxis];
    const originY = coord[yAxis] * chunks[yAxis];
    const width = Math.min(chunks[xAxis], editor.shape[xAxis] - originX);
    const height = Math.min(chunks[yAxis], editor.shape[yAxis] - originY);
    for (let j = 0; j < height; j++) {
      const row = base + j * strides[yAxis];
      for (let i = 0; i < width; i++) {
        const stored = buffer[row + i * strides[xAxis]];
        if (stored !== 0 && editor.mapId(stored) === target) {
          xs.push(originX + i);
          ys.push(originY + j);
        }
      }
    }
  }
  if (xs.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let index = 0; index < xs.length; index++) {
    if (xs[index] < minX) minX = xs[index];
    if (xs[index] > maxX) maxX = xs[index];
    if (ys[index] < minY) minY = ys[index];
    if (ys[index] > maxY) maxY = ys[index];
  }
  const width = maxX - minX + 1;
  const height = maxY - minY + 1;
  const bits = new Uint8Array(width * height);
  for (let index = 0; index < xs.length; index++) bits[(ys[index] - minY) * width + (xs[index] - minX)] = 1;
  return { minX, minY, width, height, bits };
};

/**
 * The slices along `depthAxis` on which `id` has voxels, ascending — on the
 * planes parallel to `plane` (its other fixed axes, a time point, held).
 */
export const slicesWithObject = (editor: MaskEditor, plane: MaskPlane, depthAxis: number, id: number): number[] => {
  const target = editor.mapId(id);
  if (target === 0) return [];
  const { chunks } = editor.grid;
  const strides = chunkStrides(chunks);
  const { xAxis, yAxis } = plane;
  const keys = new Set(editor.delta.keys());
  if (editor.base) for (const key of editor.base.loadedKeys()) keys.add(key);
  const found = new Set<number>();
  for (const key of keys) {
    const coord = parseChunkKey(key);
    // The chunk must hold the plane's other fixed axes (every slice of the depth axis counts).
    let base = 0;
    let onPlanes = true;
    plane.fixed.forEach((value, axis) => {
      if (axis === xAxis || axis === yAxis || axis === depthAxis) return;
      if (coord[axis] !== Math.floor(value / chunks[axis])) onPlanes = false;
      base += (value - coord[axis] * chunks[axis]) * strides[axis];
    });
    if (!onPlanes) continue;
    const buffer = editor.chunk(key);
    if (!buffer) continue;
    const originZ = coord[depthAxis] * chunks[depthAxis];
    const depth = Math.min(chunks[depthAxis], editor.shape[depthAxis] - originZ);
    const width = Math.min(chunks[xAxis], editor.shape[xAxis] - coord[xAxis] * chunks[xAxis]);
    const height = Math.min(chunks[yAxis], editor.shape[yAxis] - coord[yAxis] * chunks[yAxis]);
    for (let k = 0; k < depth; k++) {
      if (found.has(originZ + k)) continue;
      const slice = base + k * strides[depthAxis];
      scan: for (let j = 0; j < height; j++) {
        const row = slice + j * strides[yAxis];
        for (let i = 0; i < width; i++) {
          const stored = buffer[row + i * strides[xAxis]];
          if (stored !== 0 && editor.mapId(stored) === target) {
            found.add(originZ + k);
            break scan;
          }
        }
      }
    }
  }
  return [...found].sort((a, b) => a - b);
};

/** Write a shape onto `plane` as `id`; with `protectOthers`, over background and itself only. Needs an open edit. */
export const writeBitmap = (
  editor: MaskEditor,
  plane: MaskPlane,
  bitmap: PlaneBitmap,
  id: number,
  protectOthers: boolean,
): void => {
  const access = editor.plane(plane);
  const allow = protectOthers ? (old: number) => old === 0 || old === id : undefined;
  for (let j = 0; j < bitmap.height; j++) {
    for (let i = 0; i < bitmap.width; i++) {
      if (bitmap.bits[j * bitmap.width + i]) access.write(bitmap.minX + i, bitmap.minY + j, id, allow);
    }
  }
};

// ── copy from the nearest slice ──────────────────────────────────────────

export type SliceCopy = { from: number; shape: PlaneBitmap };

/**
 * The object's shape on the nearest OTHER slice that has it (the one below on
 * a tie): what "paste the previous slice here" copies. Null when the object is
 * on no other slice the session holds.
 */
export const nearestSliceShape = (
  editor: MaskEditor,
  plane: MaskPlane,
  depthAxis: number,
  id: number,
): SliceCopy | null => {
  const here = plane.fixed[depthAxis];
  let from: number | null = null;
  for (const z of slicesWithObject(editor, plane, depthAxis, id)) {
    if (z === here) continue;
    if (from === null || Math.abs(z - here) < Math.abs(from - here)) from = z;
  }
  if (from === null) return null;
  const shape = objectOnPlane(editor, planeAtDepth(plane, depthAxis, from), id);
  return shape ? { from, shape } : null;
};

// ── interpolate between slices ───────────────────────────────────────────

/** Slices further apart than this are two separate drawings, not one object to join. */
export const MAX_INTERPOLATION_GAP = 64;

const INFINITE = 1e20;

/** Felzenszwalb & Huttenlocher's 1D squared distance transform of `f`, into `d`. */
const transform1d = (f: Float64Array, n: number, d: Float64Array, v: Int32Array, z: Float64Array) => {
  let k = 0;
  v[0] = 0;
  z[0] = -INFINITE;
  z[1] = INFINITE;
  for (let q = 1; q < n; q++) {
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) {
      k--;
      s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = INFINITE;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    d[q] = (q - v[k]) * (q - v[k]) + f[v[k]];
  }
};

/** Exact Euclidean distance from every cell to the nearest cell where `bits` equals `feature`. */
const distanceTo = (bits: Uint8Array, width: number, height: number, feature: 0 | 1): Float32Array => {
  const size = Math.max(width, height);
  const f = new Float64Array(size);
  const d = new Float64Array(size);
  const v = new Int32Array(size);
  const z = new Float64Array(size + 1);
  const squared = new Float64Array(width * height);
  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) f[y] = bits[y * width + x] === feature ? 0 : INFINITE;
    transform1d(f, height, d, v, z);
    for (let y = 0; y < height; y++) squared[y * width + x] = d[y];
  }
  const out = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) f[x] = squared[y * width + x];
    transform1d(f, width, d, v, z);
    for (let x = 0; x < width; x++) out[y * width + x] = Math.sqrt(d[x]);
  }
  return out;
};

/**
 * Signed distance to a shape's edge over a `width × height` window from
 * `(minX, minY)`: negative inside, positive outside. The window has a
 * background margin, so "outside" always exists.
 */
const signedDistance = (shape: PlaneBitmap, minX: number, minY: number, width: number, height: number): Float32Array => {
  const bits = new Uint8Array(width * height);
  for (let j = 0; j < shape.height; j++) {
    for (let i = 0; i < shape.width; i++) {
      if (shape.bits[j * shape.width + i]) bits[(shape.minY - minY + j) * width + (shape.minX - minX + i)] = 1;
    }
  }
  const toShape = distanceTo(bits, width, height, 1);
  const toBackground = distanceTo(bits, width, height, 0);
  const out = new Float32Array(width * height);
  for (let index = 0; index < out.length; index++) out[index] = toShape[index] - toBackground[index];
  return out;
};

/**
 * The shape `t` of the way from `a` to `b` (0..1): where the two shapes'
 * signed distances, blended, are inside. Shape-based interpolation (Raya &
 * Udupa): an outline that grows, shrinks or drifts between two slices does so
 * evenly, and at 0 and 1 it is exactly `a` and `b`. Two shapes that do not
 * overlap at all fade out and in rather than slide: draw a slice between them.
 */
export const shapesBetween = (a: PlaneBitmap, b: PlaneBitmap, ts: readonly number[]): (PlaneBitmap | null)[] => {
  const minX = Math.min(a.minX, b.minX) - 1;
  const minY = Math.min(a.minY, b.minY) - 1;
  const width = Math.max(a.minX + a.width, b.minX + b.width) + 1 - minX;
  const height = Math.max(a.minY + a.height, b.minY + b.height) + 1 - minY;
  const da = signedDistance(a, minX, minY, width, height);
  const db = signedDistance(b, minX, minY, width, height);
  return ts.map((t) => {
    const bits = new Uint8Array(width * height);
    let any = false;
    for (let index = 0; index < bits.length; index++) {
      if ((1 - t) * da[index] + t * db[index] < 0) {
        bits[index] = 1;
        any = true;
      }
    }
    return any ? { minX, minY, width, height, bits } : null;
  });
};

export type InterpolationPlan = {
  /** Every slice to write, with its shape. */
  slices: { z: number; shape: PlaneBitmap }[];
  /** Pairs of drawn slices too far apart to join (`MAX_INTERPOLATION_GAP`). */
  skipped: number;
  /** How many slices the object is drawn on. */
  drawn: number;
};

/**
 * What filling in the object would write: for every two neighbouring slices
 * it is drawn on with a gap between them, the shapes of the slices in the gap.
 */
export const planInterpolation = (
  editor: MaskEditor,
  plane: MaskPlane,
  depthAxis: number,
  id: number,
): InterpolationPlan => {
  const zs = slicesWithObject(editor, plane, depthAxis, id);
  const plan: InterpolationPlan = { slices: [], skipped: 0, drawn: zs.length };
  for (let index = 0; index + 1 < zs.length; index++) {
    const z0 = zs[index];
    const z1 = zs[index + 1];
    if (z1 - z0 < 2) continue;
    if (z1 - z0 > MAX_INTERPOLATION_GAP) {
      plan.skipped++;
      continue;
    }
    const a = objectOnPlane(editor, planeAtDepth(plane, depthAxis, z0), id);
    const b = objectOnPlane(editor, planeAtDepth(plane, depthAxis, z1), id);
    if (!a || !b) continue;
    const between = Array.from({ length: z1 - z0 - 1 }, (_, k) => z0 + 1 + k);
    const shapes = shapesBetween(a, b, between.map((z) => (z - z0) / (z1 - z0)));
    between.forEach((z, k) => {
      const shape = shapes[k];
      if (shape) plan.slices.push({ z, shape });
    });
  }
  return plan;
};
