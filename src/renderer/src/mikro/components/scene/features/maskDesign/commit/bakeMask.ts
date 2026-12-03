import { chunkGridShape, chunkKey, chunkLength, isAllZero, parseChunkKey, zarrChunkPath } from "../grid/chunks";
import type { MaskGrid } from "../grid/maskGrid";
import { modeDownsampleChunk, staleParentChunks } from "../grid/modeDownsample";
import { decodeRle, encodeRle } from "../store/chunkDelta";
import { PROVISIONAL_ID_BASE, applyIdRemap, isProvisionalId, provisionalRenumbering } from "../store/ids";
import { ZARR_JSON, encodeMaskChunk, encodeZarrJson, maskArrayMetadata } from "../zarr/maskZarr";

/**
 * Bake a mask: the session's level-0 chunks over the base (or over
 * background, for a new mask) → one sparse zarr per level, handed to a sink
 * chunk by chunk as it is made.
 *
 * - **Level 0.** A new mask is only the chunks the session touched. Editing,
 *   every chunk of the grid is visited: the session's copy where it has one,
 *   else the base's, read and passed on as it comes (the base's dtype, codecs
 *   and sharding do not matter: the output is always this designer's layout).
 *   Untouched chunks go out first; the touched ones last, once the base's
 *   highest id is known, so the session's provisional ids can be renumbered to
 *   follow it (`store/ids.ts`).
 * - **Coarser levels** are MODE reductions of the level above, computed only
 *   under its non-empty chunks (`staleParentChunks`). The level above is kept
 *   run-length encoded meanwhile — a mask is long runs, so even a large one
 *   stays small — and dropped once the next is done.
 * - Only chunks holding an object are written; `zarr.json` closes each level.
 *
 * Merges and deletions are the session's id map, applied to every chunk as
 * it is read, before anything else looks at it.
 *
 * Renumbering preserves id order (provisional ids are above every base id
 * before and after), so it commutes with MODE's lower-id tie-break.
 */

export type BakeProgress = {
  level: number;
  levels: number;
  /** Chunks written on this level so far. */
  chunks: number;
  /** Level 0 while editing: chunks of the grid visited, of how many. */
  scanned?: number;
  total?: number;
};

export type BakeSink = {
  /** One encoded chunk of `level`, at its path under the array. */
  put: (level: number, path: string, bytes: Uint8Array) => Promise<void>;
  /** The level is complete: its `zarr.json`, after every chunk. */
  finishLevel: (level: number, metadata: Uint8Array) => Promise<void>;
};

/** The mask being edited, as the bake reads it: a full grid chunk, or null for background. */
export type BakeBase = {
  read: (coord: readonly number[], signal?: AbortSignal) => Promise<Uint32Array | null>;
};

export type BakeSummary = {
  levels: { level: number; shape: number[]; chunkCount: number; bytes: number }[];
  /** Provisional id → final id. Empty for a new mask. */
  renumbering: Map<number, number>;
  /** The highest id among the base's (and the session's own non-provisional) ids. */
  baseMax: number;
};

export class BakeIdError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BakeIdError";
  }
}

const PARALLEL_BASE_READS = 6;

const aborted = (signal?: AbortSignal) => {
  if (signal?.aborted) throw new DOMException("The bake was cancelled.", "AbortError");
};

function* gridCoords(grid: readonly number[]): Generator<number[]> {
  if (grid.some((extent) => extent <= 0)) return;
  const coord = new Array<number>(grid.length).fill(0);
  for (;;) {
    yield [...coord];
    let axis = grid.length - 1;
    while (axis >= 0) {
      coord[axis]++;
      if (coord[axis] < grid[axis]) break;
      coord[axis] = 0;
      axis--;
    }
    if (axis < 0) return;
  }
}

export const bakeMask = async (opts: {
  grid: MaskGrid;
  /** The session's level-0 chunks, by `chunkKey` (a snapshot: the bake reads them over time). */
  chunks: ReadonlyMap<string, Uint32Array>;
  base?: BakeBase | null;
  /** Merges and deletions (`MaskEditor.idRemap`), applied to every chunk first. */
  remap?: ReadonlyMap<number, number>;
  sink: BakeSink;
  signal?: AbortSignal;
  onProgress?: (progress: BakeProgress) => void;
}): Promise<BakeSummary> => {
  const { grid, sink, signal, onProgress, base } = opts;
  const dimensionNames = grid.axes.map((axis) => axis.name);
  const levels = grid.levels.length;
  const summary: BakeSummary = { levels: [], renumbering: new Map(), baseMax: 0 };
  const level0Grid = chunkGridShape(grid.levels[0].shape, grid.chunks);
  const inside = (coord: readonly number[]) =>
    coord.length === level0Grid.length && coord.every((index, axis) => index >= 0 && index < level0Grid[axis]);

  const remap = opts.remap ?? new Map<number, number>();
  const touched = new Map<string, Uint32Array>();
  const provisional = new Set<number>();
  let baseMax = 0;
  for (const [key, source] of opts.chunks) {
    if (!inside(parseChunkKey(key))) continue;
    const buffer = new Uint32Array(source);
    applyIdRemap(buffer, remap);
    touched.set(key, buffer);
    let last = -1;
    for (let index = 0; index < buffer.length; index++) {
      const value = buffer[index];
      if (value === last) continue;
      last = value;
      if (isProvisionalId(value)) provisional.add(value);
      else if (value > baseMax) baseMax = value;
    }
  }

  // ── level 0 ──────────────────────────────────────────────────────────────
  let previous = new Map<string, Uint32Array>(); // key → RLE
  let written = 0;
  let bytes = 0;
  const emit = async (level: number, key: string, buffer: Uint32Array, into: Map<string, Uint32Array>) => {
    into.set(key, encodeRle(buffer));
    const encoded = await encodeMaskChunk(buffer);
    aborted(signal);
    await sink.put(level, zarrChunkPath(parseChunkKey(key)), encoded);
    written++;
    bytes += encoded.byteLength;
  };

  if (base) {
    const total = level0Grid.reduce((product, extent) => product * extent, 1);
    let scanned = 0;
    const coords = gridCoords(level0Grid);
    const next = (): number[] | null => {
      for (;;) {
        const step = coords.next();
        if (step.done) return null;
        if (!touched.has(chunkKey(step.value))) return step.value;
        scanned++;
      }
    };
    const worker = async () => {
      for (let coord = next(); coord; coord = next()) {
        aborted(signal);
        const buffer = await base.read(coord, signal);
        aborted(signal);
        scanned++;
        if (buffer) applyIdRemap(buffer, remap);
        if (buffer && !isAllZero(buffer)) {
          for (let index = 0; index < buffer.length; index++) {
            const value = buffer[index];
            if (value > baseMax) baseMax = value;
            if (value >= PROVISIONAL_ID_BASE && provisional.size > 0) {
              throw new BakeIdError(
                "The mask already uses ids in the range new objects were numbered in while editing; it cannot be committed with new objects.",
              );
            }
          }
          await emit(0, chunkKey(coord), buffer, previous);
        }
        onProgress?.({ level: 0, levels, chunks: written, scanned, total });
      }
    };
    await Promise.all(Array.from({ length: PARALLEL_BASE_READS }, worker));
  }

  summary.renumbering = provisionalRenumbering(provisional, baseMax);
  summary.baseMax = baseMax;
  for (const [key, buffer] of touched) {
    aborted(signal);
    applyIdRemap(buffer, summary.renumbering);
    if (isAllZero(buffer)) continue;
    await emit(0, key, buffer, previous);
  }
  await finishLevel(0);

  // ── coarser levels ──────────────────────────────────────────────────────
  for (const level of grid.levels.slice(1)) {
    aborted(signal);
    const above = grid.levels[level.level - 1];
    const current = new Map<string, Uint32Array>();
    written = 0;
    bytes = 0;
    const length = chunkLength(grid.chunks);
    const parents = staleParentChunks([...previous.keys()].map(parseChunkKey), grid.chunks, level.step, level.shape);
    for (const coord of parents) {
      aborted(signal);
      const buffer = modeDownsampleChunk({
        coord,
        chunks: grid.chunks,
        shape: level.shape,
        sourceShape: above.shape,
        step: level.step,
        source: (child) => {
          const rle = previous.get(chunkKey(child));
          return rle ? decodeRle(rle, length) : null;
        },
      });
      if (!isAllZero(buffer)) await emit(level.level, chunkKey(coord), buffer, current);
    }
    previous = current;
    await finishLevel(level.level);
  }
  return summary;

  async function finishLevel(level: number) {
    const metadata = encodeZarrJson(
      maskArrayMetadata({ shape: grid.levels[level].shape, chunks: grid.chunks, dimensionNames }),
    );
    await sink.finishLevel(level, metadata);
    summary.levels.push({ level, shape: grid.levels[level].shape, chunkCount: written, bytes: bytes + metadata.byteLength });
    onProgress?.({ level, levels, chunks: written });
  }
};

export type BakedLevel = {
  level: number;
  shape: number[];
  /** Relative path → bytes, `zarr.json` included. */
  files: Map<string, Uint8Array>;
  /** Chunks written (non-empty). */
  chunkCount: number;
  bytes: number;
};

/** Bake into memory: every level's files (tests, and small masks). */
export const bakeToMemory = async (opts: Omit<Parameters<typeof bakeMask>[0], "sink">) => {
  const files = opts.grid.levels.map(() => new Map<string, Uint8Array>());
  const summary = await bakeMask({
    ...opts,
    sink: {
      put: async (level, path, bytes) => void files[level].set(path, bytes),
      finishLevel: async (level, metadata) => void files[level].set(ZARR_JSON, metadata),
    },
  });
  const levels: BakedLevel[] = summary.levels.map((level) => ({ ...level, files: files[level.level] }));
  return { levels, summary };
};

/** A NEW mask, baked into memory. */
export const bakeNewMask = async (opts: {
  grid: MaskGrid;
  chunks: ReadonlyMap<string, Uint32Array>;
  signal?: AbortSignal;
  onProgress?: (progress: BakeProgress) => void;
}): Promise<BakedLevel[]> => (await bakeToMemory(opts)).levels;
