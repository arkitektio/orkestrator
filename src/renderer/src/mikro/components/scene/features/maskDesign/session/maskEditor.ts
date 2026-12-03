import { chunkKey, chunkStrides, chunkLength, parseChunkKey } from "../grid/chunks";
import type { MaskGrid } from "../grid/maskGrid";
import { ChunkDelta, type DeltaEdit, type DeltaRecorder } from "../store/chunkDelta";

/**
 * One plane of the mask, in grid terms: which grid axes are the plane's x and
 * y, and the level-0 voxel the rest of the axes are fixed at (z, t). The
 * entries at `xAxis` / `yAxis` of `fixed` are ignored.
 */
export type MaskPlane = {
  xAxis: number;
  yAxis: number;
  fixed: readonly number[];
};

export type PlaneAccess = {
  width: number;
  height: number;
  read(x: number, y: number): number;
  /**
   * Set voxel `(x, y)` to `id`. `allow(old)` false leaves it as it is (paint
   * that protects other objects). Writing needs an open edit (`begin`).
   */
  write(x: number, y: number, id: number, allow?: (old: number) => boolean): void;
};

const UNDO_DEPTH = 100;

/**
 * The draft's texture tile, in voxels along the plane's x and y. A zarr chunk
 * may be 1024² or a whole plane; re-uploading all of it on every pointer move
 * would stutter, so the draft draws and versions sub-tiles of this size.
 */
export const DRAFT_TILE = 128;

const tileKey = (key: string, tx: number, ty: number) => `${key}#${tx}.${ty}`;

/**
 * The session's voxels: the level-0 chunks it touched (copy-on-write, a new
 * mask's untouched chunks are background), the voxel count of every id it
 * holds, and the undo / redo stacks of run-length records.
 *
 * Plain mutable state on purpose — a stroke writes thousands of voxels a
 * frame, and none of that goes through React. The store owns one editor per
 * session and republishes a revision after each step; the draft overlay asks
 * `versionOf(key)` which chunks changed since it last drew them.
 */
export class MaskEditor {
  readonly delta: ChunkDelta;
  readonly shape: readonly number[];
  private readonly strides: number[];
  private readonly counts = new Map<number, number>();
  private readonly versions = new Map<string, number>();
  private readonly tileVersions = new Map<string, number>();
  private version = 0;
  private recorder: DeltaRecorder | null = null;
  private undoStack: DeltaEdit[] = [];
  private redoStack: DeltaEdit[] = [];

  constructor(readonly grid: MaskGrid) {
    this.delta = new ChunkDelta(chunkLength(grid.chunks));
    this.shape = grid.levels[0].shape;
    this.strides = chunkStrides(grid.chunks);
  }

  get editing(): boolean {
    return this.recorder !== null;
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  /** The label of the step `undo` would take back. */
  get undoLabel(): string | null {
    return this.undoStack.at(-1)?.label ?? null;
  }

  begin(label: string): void {
    if (this.recorder) this.end();
    this.recorder = this.delta.record(label);
  }

  /** Close the open edit; an edit that changed nothing leaves no undo step. */
  end(): boolean {
    const recorder = this.recorder;
    this.recorder = null;
    if (!recorder) return false;
    const edit = recorder.finish();
    if (edit.chunks.length === 0) return false;
    this.undoStack = [...this.undoStack.slice(-(UNDO_DEPTH - 1)), edit];
    this.redoStack = [];
    return true;
  }

  /** Take back the open edit as if it never happened (a truncated fill, a cancelled press). */
  cancel(): void {
    const recorder = this.recorder;
    this.recorder = null;
    if (!recorder) return;
    this.applyEdit(recorder.finish(), "undo");
  }

  undo(): string | null {
    if (this.recorder) this.end();
    const edit = this.undoStack.pop();
    if (!edit) return null;
    this.applyEdit(edit, "undo");
    this.redoStack.push(edit);
    return edit.label;
  }

  redo(): string | null {
    const edit = this.redoStack.pop();
    if (!edit) return null;
    this.applyEdit(edit, "redo");
    this.undoStack.push(edit);
    return edit.label;
  }

  /** Voxels per id (background excluded). Only ids with voxels are listed. */
  voxelCounts(): Map<number, number> {
    const out = new Map<number, number>();
    for (const [id, count] of this.counts) if (id !== 0 && count > 0) out.set(id, count);
    return out;
  }

  /**
   * Bumped whenever voxels of a draft tile change (`DRAFT_TILE`, numbered
   * within chunk `key` along the plane's x / y); an undo or redo bumps every
   * tile of the chunks it restores. 0 for one never touched.
   */
  versionOf(key: string, tx: number, ty: number): number {
    return Math.max(this.versions.get(key) ?? 0, this.tileVersions.get(tileKey(key, tx, ty)) ?? 0);
  }

  /** The touched chunks, copied: what a commit bakes while the session goes on. */
  snapshot(): Map<string, Uint32Array> {
    const out = new Map<string, Uint32Array>();
    for (const [key, buffer] of this.delta.entries()) out.set(key, new Uint32Array(buffer));
    return out;
  }

  /** Read and write one plane. Short-lived: take a new one per pointer event. */
  plane(plane: MaskPlane): PlaneAccess {
    const { chunks } = this.grid;
    const strides = this.strides;
    const { xAxis, yAxis } = plane;
    const chunkX = chunks[xAxis];
    const chunkY = chunks[yAxis];
    // The chunk coordinate and in-chunk offset of the fixed axes, once.
    const coord = plane.fixed.map((value, axis) => Math.floor(value / chunks[axis]));
    let fixedOffset = 0;
    plane.fixed.forEach((value, axis) => {
      if (axis === xAxis || axis === yAxis) return;
      fixedOffset += (value - coord[axis] * chunks[axis]) * strides[axis];
    });
    const width = this.shape[xAxis];
    const height = this.shape[yAxis];
    const cache = new Map<number, Uint32Array | null>();
    const keys = new Map<number, string>();
    const writable = new Set<number>();
    const keyFor = (cx: number, cy: number): string => {
      const slot = cy * 1_000_003 + cx;
      let key = keys.get(slot);
      if (key === undefined) {
        coord[xAxis] = cx;
        coord[yAxis] = cy;
        key = chunkKey(coord);
        keys.set(slot, key);
      }
      return key;
    };
    let lastTile = "";
    let lastSlot = -1;
    let lastTx = -1;
    let lastTy = -1;
    const offsetOf = (x: number, y: number, cx: number, cy: number) =>
      fixedOffset + (x - cx * chunkX) * strides[xAxis] + (y - cy * chunkY) * strides[yAxis];

    return {
      width,
      height,
      read: (x, y) => {
        if (x < 0 || y < 0 || x >= width || y >= height) return 0;
        const cx = Math.floor(x / chunkX);
        const cy = Math.floor(y / chunkY);
        const slot = cy * 1_000_003 + cx;
        let buffer = cache.get(slot);
        if (buffer === undefined) {
          buffer = this.delta.get(keyFor(cx, cy)) ?? null;
          cache.set(slot, buffer);
        }
        return buffer ? buffer[offsetOf(x, y, cx, cy)] : 0;
      },
      write: (x, y, id, allow) => {
        if (x < 0 || y < 0 || x >= width || y >= height) return;
        const recorder = this.recorder;
        if (!recorder) throw new Error("A mask write needs an open edit (begin).");
        const cx = Math.floor(x / chunkX);
        const cy = Math.floor(y / chunkY);
        const slot = cy * 1_000_003 + cx;
        const key = keyFor(cx, cy);
        let buffer = cache.get(slot) ?? null;
        if (!buffer || !writable.has(slot)) {
          // Through the recorder once per chunk, so the edit keeps its
          // "before" (idempotent across accesses of one edit). A new mask has
          // no base: an untouched chunk starts as background.
          buffer = recorder.touch(key, () => null);
          cache.set(slot, buffer);
          writable.add(slot);
        }
        const offset = offsetOf(x, y, cx, cy);
        const old = buffer[offset];
        if (old === id || (allow && !allow(old))) return;
        buffer[offset] = id;
        this.bump(old, -1);
        this.bump(id, 1);
        const tx = Math.floor((x - cx * chunkX) / DRAFT_TILE);
        const ty = Math.floor((y - cy * chunkY) / DRAFT_TILE);
        if (slot !== lastSlot || tx !== lastTx || ty !== lastTy) {
          lastSlot = slot;
          lastTx = tx;
          lastTy = ty;
          lastTile = tileKey(key, tx, ty);
        }
        this.tileVersions.set(lastTile, ++this.version);
      },
    };
  }

  private bump(id: number, by: number): void {
    if (id === 0) return;
    const next = (this.counts.get(id) ?? 0) + by;
    if (next === 0) this.counts.delete(id);
    else this.counts.set(id, next);
  }

  private countChunk(buffer: Uint32Array | undefined, sign: 1 | -1): void {
    if (!buffer) return;
    let run = buffer[0];
    let length = 0;
    for (let index = 0; index < buffer.length; index++) {
      if (buffer[index] === run) {
        length++;
        continue;
      }
      this.bump(run, sign * length);
      run = buffer[index];
      length = 1;
    }
    if (length > 0) this.bump(run, sign * length);
  }

  private applyEdit(edit: DeltaEdit, direction: "undo" | "redo"): void {
    for (const chunk of edit.chunks) {
      this.countChunk(this.delta.get(chunk.key), -1);
      this.delta.apply({ label: edit.label, chunks: [chunk] }, direction);
      this.countChunk(this.delta.get(chunk.key), 1);
      this.versions.set(chunk.key, ++this.version);
    }
  }
}

/** The chunk keys of the delta that hold voxels of `plane`. */
export const chunksOnPlane = (editor: MaskEditor, plane: MaskPlane): string[] => {
  const { chunks } = editor.grid;
  const out: string[] = [];
  for (const key of editor.delta.keys()) {
    const coord = parseChunkKey(key);
    const onPlane = coord.every(
      (index, axis) =>
        axis === plane.xAxis || axis === plane.yAxis || index === Math.floor(plane.fixed[axis] / chunks[axis]),
    );
    if (onPlane) out.push(key);
  }
  return out;
};
