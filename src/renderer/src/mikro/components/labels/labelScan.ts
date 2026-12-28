import type { WindowRange } from "@/core/data/zarr/readArrayWindow";
import type { LabelBox } from "./labelBox";

/**
 * Which objects a mask holds, read off the mask itself: every id and its box. For a mask no
 * box table was made for. The finest level that is cheap to read whole, slab by slab.
 */

export type LabelObject = { id: number; box: LabelBox };

/** The finest level up to this many voxels is read... */
const PREFERRED_VOXELS = 16 * 1024 * 1024;
/** ...else the coarsest, up to this many. */
const MAX_VOXELS = 64 * 1024 * 1024;
const SLAB_VOXELS = 2 * 1024 * 1024;
/** Objects kept: past it the list says it is cut. */
export const MAX_OBJECTS = 20_000;

export type ScanLevel<S> = {
  level: number;
  shape: readonly number[];
  chunkShape?: readonly number[] | null;
  store: S;
};

const voxelsOf = (shape: readonly number[], spatial: readonly number[]) =>
  spatial.reduce((product, d) => product * shape[d], 1);

/** The level to read, or null when even the coarsest is too large. */
export const pickScanLevel = <L extends { level: number; shape: readonly number[] }>(
  levels: readonly L[],
  spatial: readonly number[],
): L | null => {
  const finestFirst = [...levels].sort((a, b) => a.level - b.level);
  const cheap = finestFirst.find((level) => voxelsOf(level.shape, spatial) <= PREFERRED_VOXELS);
  if (cheap) return cheap;
  const coarsest = finestFirst.at(-1);
  return coarsest && voxelsOf(coarsest.shape, spatial) <= MAX_VOXELS ? coarsest : null;
};

type Window = { shape: readonly number[]; strides: readonly number[]; data: ArrayLike<number | bigint> };

/** id → [min, max) per spatial axis, flat: min0, max0, min1, max1, … */
type Found = Map<number, number[]>;

/** Adds what one window holds. `spatial`: 1 to 3 dims in array order; `offset`: where the window starts along the first. */
export const scanWindow = (
  window: Window,
  spatial: readonly number[],
  offset: number,
  background: number,
  found: Found,
): { cut: boolean } => {
  const { shape, strides, data } = window;
  // Outer, middle, inner; a mask of fewer axes has one step along the rest.
  const dims = [...Array<number>(3 - spatial.length).fill(-1), ...spatial];
  const [no, nm, ni] = dims.map((d) => (d < 0 ? 1 : shape[d]));
  const [so, sm, si] = dims.map((d) => (d < 0 ? 0 : strides[d]));
  let cut = false;
  const at = [0, 0, 0];
  const add = (raw: number | bigint, start: number, stop: number) => {
    const id = Number(raw);
    if (id === background || !Number.isFinite(id)) return;
    let box = found.get(id);
    if (!box) {
      if (found.size >= MAX_OBJECTS) {
        cut = true;
        return;
      }
      box = spatial.flatMap(() => [Infinity, -Infinity]);
      found.set(id, box);
    }
    for (let k = 0; k < spatial.length; k++) {
      const axis = 3 - spatial.length + k;
      const shift = k === 0 ? offset : 0;
      const low = (axis === 2 ? start : at[axis]) + shift;
      const high = (axis === 2 ? stop : at[axis] + 1) + shift;
      if (low < box[2 * k]) box[2 * k] = low;
      if (high > box[2 * k + 1]) box[2 * k + 1] = high;
    }
  };
  for (at[0] = 0; at[0] < no; at[0]++) {
    for (at[1] = 0; at[1] < nm; at[1]++) {
      const row = at[0] * so + at[1] * sm;
      // Run by run: a mask is long stretches of one id.
      let start = 0;
      let current = data[row];
      for (let i = 1; i < ni; i++) {
        const value = data[row + i * si];
        if (value === current) continue;
        add(current, start, i);
        start = i;
        current = value;
      }
      if (ni > 0) add(current, start, ni);
    }
  }
  return { cut };
};

export type LabelScan = {
  objects: LabelObject[];
  /** More objects than are listed. */
  truncated: boolean;
  /** Level-0 voxels per voxel read, the largest over the axes: above 1, small objects may be missing. */
  scale: number;
};

/** Reads `level` whole at the `pins` of its other axes. Boxes come out in level-0 voxels. */
export const scanLabels = async <S>(input: {
  level: ScanLevel<S>;
  axisNames: readonly string[];
  /** Level 0's shape. */
  baseShape: readonly number[];
  /** Level-0 voxels per voxel of `level`, per axis; worked out from the shapes where null. */
  factors: readonly number[] | null;
  /** Dims along the mask's rendered axes, in array order. */
  spatial: readonly number[];
  /** The index read along each other dim. */
  pins: readonly (number | null)[];
  background: number;
  read: (store: S, ranges: WindowRange[]) => Promise<Window>;
}): Promise<LabelScan> => {
  const { level, axisNames, baseShape, spatial, pins, background, read } = input;
  const factorOf = (d: number) => input.factors?.[d] ?? baseShape[d] / level.shape[d];
  const [outer] = spatial;
  const depth = level.shape[outer];
  // Whole chunks per slab, so none is read twice.
  const chunk = Math.max(1, level.chunkShape?.[outer] ?? 1);
  const wanted = SLAB_VOXELS / Math.max(1, voxelsOf(level.shape, spatial) / depth);
  const slab = Math.max(1, Math.floor(wanted / chunk)) * chunk;

  const found: Found = new Map();
  let truncated = false;
  for (let start = 0; start < depth; start += slab) {
    const ranges = level.shape.map((extent, d): WindowRange => {
      if (d === outer) return { start, stop: Math.min(depth, start + slab) };
      if (spatial.includes(d)) return { start: 0, stop: extent };
      const index = Math.min(extent - 1, Math.floor((pins[d] ?? 0) / factorOf(d)));
      return { start: index, stop: index + 1 };
    });
    const window = await read(level.store, ranges);
    if (scanWindow(window, spatial, start, background, found).cut) truncated = true;
  }

  const objects = [...found]
    .sort(([a], [b]) => a - b)
    .map(([id, flat]): LabelObject => ({
      id,
      box: Object.fromEntries(
        spatial.map((d, k) => [
          axisNames[d],
          [flat[2 * k] * factorOf(d), Math.min(baseShape[d], flat[2 * k + 1] * factorOf(d))] as [number, number],
        ]),
      ),
    }));
  return { objects, truncated, scale: Math.max(...spatial.map(factorOf)) };
};
