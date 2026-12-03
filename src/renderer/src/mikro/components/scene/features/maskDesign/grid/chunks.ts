/**
 * Chunk addressing for a mask grid: which chunk a voxel lives in, where a
 * chunk starts, what a chunk is called in memory and in the zarr store.
 *
 * Every chunk buffer the designer holds is the FULL chunk shape, edge chunks
 * included: zarr v3's regular chunk grid stores edge chunks padded to the
 * chunk shape, so a buffer can be encoded as it is. Voxels past the array's
 * extent are fill (0) and never drawn.
 *
 * Coordinates are in array order (slowest axis first), C-ordered buffers.
 */

export type ChunkCoord = readonly number[];

/** Chunks per axis. */
export const chunkGridShape = (shape: readonly number[], chunks: readonly number[]): number[] =>
  shape.map((extent, axis) => Math.ceil(extent / chunks[axis]));

/** Voxels in one (full) chunk. */
export const chunkLength = (chunks: readonly number[]): number => chunks.reduce((total, edge) => total * edge, 1);

/** C-order strides of a chunk buffer. */
export const chunkStrides = (chunks: readonly number[]): number[] => {
  const strides = new Array<number>(chunks.length);
  let stride = 1;
  for (let axis = chunks.length - 1; axis >= 0; axis--) {
    strides[axis] = stride;
    stride *= chunks[axis];
  }
  return strides;
};

/** The in-memory key of a chunk ("0.3.2"). */
export const chunkKey = (coord: ChunkCoord): string => coord.join(".");

export const parseChunkKey = (key: string): number[] => key.split(".").map(Number);

/** The chunk's object path under its array, zarr v3 default encoding with "/" ("c/0/3/2"). */
export const zarrChunkPath = (coord: ChunkCoord): string => `c/${coord.join("/")}`;

/** The voxel a chunk starts at. */
export const chunkOrigin = (coord: ChunkCoord, chunks: readonly number[]): number[] =>
  coord.map((index, axis) => index * chunks[axis]);

/** The chunk holding `voxel`, and the voxel's index inside that chunk's buffer. */
export const locateVoxel = (
  voxel: readonly number[],
  chunks: readonly number[],
  strides: readonly number[] = chunkStrides(chunks),
): { coord: number[]; offset: number } => {
  const coord = new Array<number>(voxel.length);
  let offset = 0;
  for (let axis = 0; axis < voxel.length; axis++) {
    const index = Math.floor(voxel[axis] / chunks[axis]);
    coord[axis] = index;
    offset += (voxel[axis] - index * chunks[axis]) * strides[axis];
  }
  return { coord, offset };
};

/** Whether a voxel lies inside the array. */
export const inBounds = (voxel: readonly number[], shape: readonly number[]): boolean =>
  voxel.every((value, axis) => value >= 0 && value < shape[axis]);

/**
 * Every chunk intersecting the half-open voxel box [start, end), clipped to
 * the array.
 */
export const chunksInBox = (
  start: readonly number[],
  end: readonly number[],
  shape: readonly number[],
  chunks: readonly number[],
): number[][] => {
  const lo = start.map((value, axis) => Math.max(0, Math.floor(value / chunks[axis])));
  const hi = end.map((value, axis) =>
    Math.min(Math.ceil(shape[axis] / chunks[axis]), Math.ceil(Math.min(value, shape[axis]) / chunks[axis])),
  );
  if (lo.some((value, axis) => value >= hi[axis])) return [];
  const out: number[][] = [];
  const cursor = [...lo];
  for (;;) {
    out.push([...cursor]);
    let axis = cursor.length - 1;
    while (axis >= 0) {
      cursor[axis] += 1;
      if (cursor[axis] < hi[axis]) break;
      cursor[axis] = lo[axis];
      axis -= 1;
    }
    if (axis < 0) return out;
  }
};

/** True when no voxel of the buffer is set. */
export const isAllZero = (buffer: Uint32Array): boolean => {
  for (let index = 0; index < buffer.length; index++) if (buffer[index] !== 0) return false;
  return true;
};
