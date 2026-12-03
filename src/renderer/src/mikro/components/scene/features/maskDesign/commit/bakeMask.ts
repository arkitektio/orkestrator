import { chunkKey, chunkGridShape, isAllZero, parseChunkKey, zarrChunkPath } from "../grid/chunks";
import type { MaskGrid } from "../grid/maskGrid";
import { modeDownsampleChunk, staleParentChunks } from "../grid/modeDownsample";
import { ZARR_JSON, encodeMaskChunk, encodeZarrJson, maskArrayMetadata } from "../zarr/maskZarr";

/**
 * Bake a NEW mask: the session's level-0 chunks → one sparse zarr per level.
 *
 * A new mask has no base, so every chunk the session never touched is
 * background, and so is every coarser chunk above only background. Level L is
 * therefore computed from level L-1's non-empty chunks alone
 * (`staleParentChunks`), MODE-reduced (`modeDownsampleChunk`), and only
 * chunks holding an object are encoded: an all-background chunk is never
 * written, and reads as fill.
 *
 * Pure apart from the gzip stream; the caller runs it off the main thread.
 */

export type BakedLevel = {
  level: number;
  shape: number[];
  /** Relative path → bytes, `zarr.json` included (the uploader sends it last). */
  files: Map<string, Uint8Array>;
  /** Chunks written (non-empty). */
  chunkCount: number;
  bytes: number;
};

export type BakeProgress = { level: number; levels: number; chunks: number };

export const bakeNewMask = async (opts: {
  grid: MaskGrid;
  /** The session's level-0 chunks, by `chunkKey`. */
  chunks: ReadonlyMap<string, Uint32Array>;
  signal?: AbortSignal;
  onProgress?: (progress: BakeProgress) => void;
}): Promise<BakedLevel[]> => {
  const { grid, signal, onProgress } = opts;
  const dimensionNames = grid.axes.map((axis) => axis.name);
  const baked: BakedLevel[] = [];

  let previous = new Map<string, Uint32Array>();
  const level0Grid = chunkGridShape(grid.levels[0].shape, grid.chunks);
  for (const [key, buffer] of opts.chunks) {
    const coord = parseChunkKey(key);
    const inside = coord.length === level0Grid.length && coord.every((index, axis) => index >= 0 && index < level0Grid[axis]);
    if (inside && !isAllZero(buffer)) previous.set(key, buffer);
  }

  for (const level of grid.levels) {
    if (signal?.aborted) throw new DOMException("The bake was cancelled.", "AbortError");
    let current: Map<string, Uint32Array>;
    if (level.level === 0) {
      current = previous;
    } else {
      const above = grid.levels[level.level - 1];
      current = new Map();
      const parents = staleParentChunks(
        [...previous.keys()].map(parseChunkKey),
        grid.chunks,
        level.step,
        level.shape,
      );
      for (const coord of parents) {
        const buffer = modeDownsampleChunk({
          coord,
          chunks: grid.chunks,
          shape: level.shape,
          sourceShape: above.shape,
          step: level.step,
          source: (source) => previous.get(chunkKey(source)),
        });
        if (!isAllZero(buffer)) current.set(chunkKey(coord), buffer);
      }
    }

    const files = new Map<string, Uint8Array>();
    let bytes = 0;
    for (const [key, buffer] of current) {
      const encoded = await encodeMaskChunk(buffer);
      files.set(zarrChunkPath(parseChunkKey(key)), encoded);
      bytes += encoded.byteLength;
    }
    const metadata = encodeZarrJson(maskArrayMetadata({ shape: level.shape, chunks: grid.chunks, dimensionNames }));
    files.set(ZARR_JSON, metadata);
    bytes += metadata.byteLength;

    baked.push({ level: level.level, shape: level.shape, files, chunkCount: current.size, bytes });
    onProgress?.({ level: level.level, levels: grid.levels.length, chunks: current.size });
    previous = current;
  }

  return baked;
};
