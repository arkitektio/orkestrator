import { chunkKey, chunkOrigin, chunkStrides, chunksInBox, chunkLength } from "./chunks";

/**
 * MODE reduction of one chunk of level L from level L-1, and which chunks of
 * level L a set of changed level L-1 chunks makes stale.
 *
 * A level-L voxel `t` is the most frequent id in the level L-1 block
 * `[t * step, (t + 1) * step)`, clipped to level L-1's extent (the last block
 * of an odd extent is partial; a block wholly outside is 0). Ties go to a
 * non-zero id over background — a thin object survives one more level — and
 * then to the lower id, so the result is deterministic.
 *
 * `source(coord)` answers a level L-1 chunk buffer, or null/undefined for one
 * that holds only background (never uploaded, never touched).
 */

export type ChunkSource = (coord: readonly number[]) => Uint32Array | null | undefined;

export const modeDownsampleChunk = (opts: {
  /** The level-L chunk to compute. */
  coord: readonly number[];
  chunks: readonly number[];
  /** Level L's shape. */
  shape: readonly number[];
  /** Level L-1's shape. */
  sourceShape: readonly number[];
  step: readonly number[];
  source: ChunkSource;
}): Uint32Array => {
  const { coord, chunks, shape, sourceShape, step, source } = opts;
  const rank = chunks.length;
  const out = new Uint32Array(chunkLength(chunks));
  const strides = chunkStrides(chunks);
  const origin = chunkOrigin(coord, chunks);

  const cache = new Map<string, Uint32Array | null>();
  const sourceChunk = (c: number[]): Uint32Array | null => {
    const key = chunkKey(c);
    let hit = cache.get(key);
    if (hit === undefined) {
      hit = source(c) ?? null;
      cache.set(key, hit);
    }
    return hit;
  };

  // Per-block scratch: distinct values and their counts.
  const blockSize = step.reduce((total, value) => total * value, 1);
  const values = new Uint32Array(blockSize);
  const counts = new Uint32Array(blockSize);

  // The part of the chunk inside level L.
  const extent = chunks.map((edge, axis) => Math.max(0, Math.min(edge, shape[axis] - origin[axis])));
  if (extent.some((value) => value === 0)) return out;

  const local = new Array<number>(rank).fill(0);
  const blockStart = new Array<number>(rank);
  const blockEnd = new Array<number>(rank);
  const cursor = new Array<number>(rank);
  const srcCoord = new Array<number>(rank);

  for (;;) {
    let empty = false;
    for (let axis = 0; axis < rank; axis++) {
      blockStart[axis] = (origin[axis] + local[axis]) * step[axis];
      blockEnd[axis] = Math.min(blockStart[axis] + step[axis], sourceShape[axis]);
      if (blockStart[axis] >= blockEnd[axis]) empty = true;
    }

    let best = 0;
    if (!empty) {
      let distinct = 0;
      for (let axis = 0; axis < rank; axis++) cursor[axis] = blockStart[axis];
      for (;;) {
        let offset = 0;
        for (let axis = 0; axis < rank; axis++) {
          const index = Math.floor(cursor[axis] / chunks[axis]);
          srcCoord[axis] = index;
          offset += (cursor[axis] - index * chunks[axis]) * strides[axis];
        }
        const buffer = sourceChunk(srcCoord);
        const value = buffer ? buffer[offset] : 0;
        let slot = 0;
        while (slot < distinct && values[slot] !== value) slot++;
        if (slot === distinct) {
          values[slot] = value;
          counts[slot] = 0;
          distinct++;
        }
        counts[slot]++;

        let axis = rank - 1;
        while (axis >= 0) {
          cursor[axis]++;
          if (cursor[axis] < blockEnd[axis]) break;
          cursor[axis] = blockStart[axis];
          axis--;
        }
        if (axis < 0) break;
      }
      let bestCount = 0;
      for (let slot = 0; slot < distinct; slot++) {
        const value = values[slot];
        const count = counts[slot];
        const better =
          count > bestCount ||
          (count === bestCount && ((best === 0 && value !== 0) || (value !== 0 && value < best)));
        if (better) {
          best = value;
          bestCount = count;
        }
      }
    }

    let outOffset = 0;
    for (let axis = 0; axis < rank; axis++) outOffset += local[axis] * strides[axis];
    out[outOffset] = best;

    let axis = rank - 1;
    while (axis >= 0) {
      local[axis]++;
      if (local[axis] < extent[axis]) break;
      local[axis] = 0;
      axis--;
    }
    if (axis < 0) return out;
  }
};

/**
 * The level-L chunks covering any voxel of the given level L-1 chunks: what
 * must be recomputed when those changed.
 */
export const staleParentChunks = (
  changed: Iterable<readonly number[]>,
  chunks: readonly number[],
  step: readonly number[],
  shape: readonly number[],
): number[][] => {
  const seen = new Map<string, number[]>();
  for (const coord of changed) {
    const start = coord.map((index, axis) => Math.floor((index * chunks[axis]) / step[axis]));
    const end = coord.map((index, axis) => Math.ceil(((index + 1) * chunks[axis]) / step[axis]));
    for (const parent of chunksInBox(start, end, shape, chunks)) seen.set(chunkKey(parent), parent);
  }
  return [...seen.values()];
};
