import { chunkKey, chunkStrides, chunkLength, parseChunkKey } from "../grid/chunks";
import type { MaskGrid } from "../grid/maskGrid";
import { ChunkDelta, type DeltaEdit, type DeltaRecorder } from "../store/chunkDelta";
import { resolveIdRemap } from "../store/ids";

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

/** The plane parallel to `plane` at index `depth` of `depthAxis`: another slice of the same stack. */
export const planeAtDepth = (plane: MaskPlane, depthAxis: number, depth: number): MaskPlane => {
  if (plane.fixed[depthAxis] === depth) return plane;
  const fixed = [...plane.fixed];
  fixed[depthAxis] = depth;
  return { xAxis: plane.xAxis, yAxis: plane.yAxis, fixed };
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
 * What a read answers where the base mask has not loaded yet (edit mode).
 * Never background and never an id a tool would take for one: a fill stops
 * at it, a pick refuses it. The tools ask `missing` first and do not act
 * until the chunks they reach have loaded, so this is the backstop.
 */
export const UNLOADED_ID = 0xffffffff;

/**
 * The mask being edited, chunk by chunk (`session/baseMask.ts`). `get` answers
 * a chunk's buffer, `null` for one holding only background (or never written),
 * and `undefined` while it has not loaded — the three must never be confused:
 * a write into a chunk that has not loaded would start it from zeros and erase
 * every object in it at commit.
 */
export type BaseChunks = {
  get(key: string): Uint32Array | null | undefined;
  /** The chunks loaded with something in them. */
  loadedKeys(): Iterable<string>;
};

/** A rectangle on a plane, in voxels, both ends included. */
export type PlaneRect = { minX: number; minY: number; maxX: number; maxY: number };

/**
 * The draft's texture tile, in voxels along the plane's x and y. A zarr chunk
 * may be 1024² or a whole plane; re-uploading all of it on every pointer move
 * would stutter, so the draft draws and versions sub-tiles of this size.
 */
export const DRAFT_TILE = 128;

/**
 * A draft tile's name: the chunk and, per grid axis, which `DRAFT_TILE`-sized
 * block of the chunk it lies in. Named by BLOCK, not by the plane's own tile
 * numbers, so the planes through one voxel agree: a stroke on an XY slice
 * moves the version an XZ panel asks for where the two cross (the quad draws
 * three planes of one session), and leaves the slices it did not touch alone.
 */
const tileKey = (key: string, blocks: readonly number[]) => `${key}#${blocks.join(".")}`;

/** The block of every axis `plane` fixes, within its chunk; its x / y entries are filled per tile. */
const planeBlocks = (plane: MaskPlane, chunks: readonly number[]): number[] =>
  plane.fixed.map((value, axis) =>
    axis === plane.xAxis || axis === plane.yAxis
      ? 0
      : Math.floor((value - Math.floor(value / chunks[axis]) * chunks[axis]) / DRAFT_TILE),
  );

const UNLOADED = "unloaded" as const;

/**
 * The session's voxels: the level-0 chunks it touched (copy-on-write, a new
 * mask's untouched chunks are background), the voxel count of every id it
 * holds, and the undo / redo stacks of run-length records.
 *
 * Plain mutable state on purpose — a stroke writes thousands of voxels a
 * frame, and none of that goes through React. The store owns one editor per
 * session and republishes a revision after each step; the draft overlay asks
 * `versionOf(key, plane, tx, ty)` which tiles changed since it last drew them.
 */
export class MaskEditor {
  readonly delta: ChunkDelta;
  readonly shape: readonly number[];
  private readonly strides: number[];
  private readonly counts = new Map<number, number>();
  private readonly versions = new Map<string, number>();
  private readonly tileVersions = new Map<string, number>();
  /** The last write into each chunk, from any plane: what a cut through the stack redraws by. */
  private readonly chunkVersions = new Map<string, number>();
  private version = 0;
  private recorder: DeltaRecorder | null = null;
  private refusedWrites = 0;
  /**
   * Merges and deletions: stored id → the id it now reads as (0 = deleted),
   * resolved (no chains). Applied wherever the mask is READ — the draft, the
   * tools, the counts, the bake — never written into the chunks, so a merge
   * of objects that span chunks the session never loaded costs nothing, and
   * undoing it is putting the map back.
   */
  private remap = new Map<number, number>();
  private remapVersion = 0;
  private undoStack: DeltaEdit[] = [];
  private redoStack: DeltaEdit[] = [];

  constructor(
    readonly grid: MaskGrid,
    readonly base: BaseChunks | null = null,
  ) {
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
    this.refusedWrites = 0;
  }

  /** Voxels the open (or last) edit could not write: their chunk of the base had not loaded. */
  get refused(): number {
    return this.refusedWrites;
  }

  /** What a stored id reads as now. */
  mapId(id: number): number {
    if (id === 0 || this.remap.size === 0) return id;
    const to = this.remap.get(id);
    return to === undefined ? id : to;
  }

  /** The id map, for the bake. */
  idRemap(): ReadonlyMap<number, number> {
    return new Map(this.remap);
  }

  /**
   * Merge `ids` into `into`: every voxel of them reads as `into` from now on,
   * across the whole mask. One undo step. False when nothing changes.
   */
  merge(ids: Iterable<number>, into: number, label = "Merge"): boolean {
    const target = this.mapId(into);
    if (target === 0) return false;
    return this.changeRemap(label, ids, target);
  }

  /** Delete objects: their voxels read as background, across the whole mask. One undo step. */
  remove(ids: Iterable<number>, label = "Delete"): boolean {
    return this.changeRemap(label, ids, 0);
  }

  private changeRemap(label: string, ids: Iterable<number>, to: number): boolean {
    if (this.recorder) this.end();
    const next = new Map(this.remap);
    let changed = false;
    for (const id of ids) {
      const now = this.mapId(id);
      if (now === 0 || now === to) continue;
      // Keyed on what the id reads as now: the earlier entries pointing at it follow.
      next.set(now, to);
      changed = true;
    }
    if (!changed) return false;
    const before = [...this.remap];
    this.remap = resolveIdRemap(next);
    const edit: DeltaEdit = { label, chunks: [], remap: { before, after: [...this.remap] } };
    this.undoStack = [...this.undoStack.slice(-(UNDO_DEPTH - 1)), edit];
    this.redoStack = [];
    this.remapVersion = ++this.version;
    return true;
  }

  /** The chunk as a read sees it: the session's copy, else the base's; `undefined` = not loaded. */
  chunk(key: string): Uint32Array | null | undefined {
    const own = this.delta.get(key);
    if (own) return own;
    return this.base ? this.base.get(key) : null;
  }

  /** The keys of the chunks of `plane` that `rect` overlaps. */
  chunksIn(plane: MaskPlane, rect: PlaneRect): string[] {
    const { chunks } = this.grid;
    const { xAxis, yAxis } = plane;
    const minX = Math.max(0, Math.floor(rect.minX));
    const minY = Math.max(0, Math.floor(rect.minY));
    const maxX = Math.min(this.shape[xAxis] - 1, Math.floor(rect.maxX));
    const maxY = Math.min(this.shape[yAxis] - 1, Math.floor(rect.maxY));
    if (maxX < minX || maxY < minY) return [];
    const coord = plane.fixed.map((value, axis) => Math.floor(value / chunks[axis]));
    const out: string[] = [];
    for (let cy = Math.floor(minY / chunks[yAxis]); cy <= Math.floor(maxY / chunks[yAxis]); cy++) {
      for (let cx = Math.floor(minX / chunks[xAxis]); cx <= Math.floor(maxX / chunks[xAxis]); cx++) {
        coord[xAxis] = cx;
        coord[yAxis] = cy;
        out.push(chunkKey(coord));
      }
    }
    return out;
  }

  /** The chunks `rect` overlaps whose base has not loaded: what a tool must wait for. */
  missing(plane: MaskPlane, rect: PlaneRect): string[] {
    if (!this.base) return [];
    return this.chunksIn(plane, rect).filter((key) => this.chunk(key) === undefined);
  }

  /** Base chunks arrived: their tiles must be drawn again. */
  baseArrived(keys: Iterable<string>): void {
    for (const key of keys) if (!this.delta.has(key)) this.versions.set(key, ++this.version);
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

  /**
   * Voxels per id (background excluded) in the chunks the session holds.
   * Editing a mask, a base object's count covers only the chunks touched.
   */
  voxelCounts(): Map<number, number> {
    const out = new Map<number, number>();
    for (const [stored, count] of this.counts) {
      const id = this.mapId(stored);
      if (id !== 0 && count > 0) out.set(id, (out.get(id) ?? 0) + count);
    }
    return out;
  }

  /**
   * Bumped whenever voxels of a draft tile change (`DRAFT_TILE`, numbered
   * within chunk `key` along `plane`'s x / y), from whichever plane they were
   * written; an undo or redo bumps every tile of the chunks it restores. 0 for
   * one never touched.
   */
  versionOf(key: string, plane: MaskPlane, tx: number, ty: number): number {
    const blocks = planeBlocks(plane, this.grid.chunks);
    blocks[plane.xAxis] = tx;
    blocks[plane.yAxis] = ty;
    return Math.max(this.remapVersion, this.versions.get(key) ?? 0, this.tileVersions.get(tileKey(key, blocks)) ?? 0);
  }

  /**
   * Bumped whenever any voxel of chunk `key` changes, it arrives from the base,
   * or an undo, a merge or a delete changes what it reads as. 0 for one never
   * touched. The oblique draft, which cuts through slices, draws by this.
   */
  chunkVersion(key: string): number {
    return Math.max(this.remapVersion, this.versions.get(key) ?? 0, this.chunkVersions.get(key) ?? 0);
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
    // `undefined` in the cache = not looked up; UNLOADED marks a base chunk not loaded yet.
    const cache = new Map<number, Uint32Array | null | typeof UNLOADED>();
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
    const blocks = planeBlocks(plane, chunks);
    const offsetOf = (x: number, y: number, cx: number, cy: number) =>
      fixedOffset + (x - cx * chunkX) * strides[xAxis] + (y - cy * chunkY) * strides[yAxis];
    /**
     * The tile holding `(x, y)` is drawn again too. For a voxel on a tile's
     * edge: the draft's outline mode draws a voxel by its neighbours, so the
     * tile next door shows this write as well.
     */
    const neighbourBlocks = [...blocks];
    const bumpTileAt = (x: number, y: number) => {
      if (x < 0 || y < 0 || x >= width || y >= height) return;
      const cx = Math.floor(x / chunkX);
      const cy = Math.floor(y / chunkY);
      neighbourBlocks[xAxis] = Math.floor((x - cx * chunkX) / DRAFT_TILE);
      neighbourBlocks[yAxis] = Math.floor((y - cy * chunkY) / DRAFT_TILE);
      this.tileVersions.set(tileKey(keyFor(cx, cy), neighbourBlocks), this.version);
    };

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
          const found = this.chunk(keyFor(cx, cy));
          buffer = found === undefined ? UNLOADED : found;
          cache.set(slot, buffer);
        }
        if (buffer === UNLOADED) return UNLOADED_ID;
        return buffer ? this.mapId(buffer[offsetOf(x, y, cx, cy)]) : 0;
      },
      write: (x, y, id, allow) => {
        if (x < 0 || y < 0 || x >= width || y >= height) return;
        const recorder = this.recorder;
        if (!recorder) throw new Error("A mask write needs an open edit (begin).");
        const cx = Math.floor(x / chunkX);
        const cy = Math.floor(y / chunkY);
        const slot = cy * 1_000_003 + cx;
        const key = keyFor(cx, cy);
        let buffer: Uint32Array | null = null;
        if (writable.has(slot)) {
          buffer = cache.get(slot) as Uint32Array;
        } else {
          const fresh = !this.delta.has(key);
          const base = fresh && this.base ? this.base.get(key) : null;
          if (base === undefined) {
            // Not loaded: starting it from zeros would erase the base's objects.
            this.refusedWrites++;
            return;
          }
          // Through the recorder once per chunk, so the edit keeps its
          // "before" (idempotent across accesses of one edit). A chunk enters
          // the session as a copy of the base, or as background.
          buffer = recorder.touch(key, () => base);
          if (fresh) this.countChunk(buffer, 1);
          cache.set(slot, buffer);
          writable.add(slot);
        }
        const offset = offsetOf(x, y, cx, cy);
        const old = buffer[offset];
        // `allow` judges what the voxel reads as (a merged object is its target).
        if (old === id || (allow && !allow(this.mapId(old)))) return;
        buffer[offset] = id;
        this.bump(old, -1);
        this.bump(id, 1);
        const tx = Math.floor((x - cx * chunkX) / DRAFT_TILE);
        const ty = Math.floor((y - cy * chunkY) / DRAFT_TILE);
        if (slot !== lastSlot || tx !== lastTx || ty !== lastTy) {
          lastSlot = slot;
          lastTx = tx;
          lastTy = ty;
          blocks[xAxis] = tx;
          blocks[yAxis] = ty;
          lastTile = tileKey(key, blocks);
        }
        this.tileVersions.set(lastTile, ++this.version);
        this.chunkVersions.set(key, this.version);
        const inX = (x - cx * chunkX) % DRAFT_TILE;
        const inY = (y - cy * chunkY) % DRAFT_TILE;
        if (inX === 0) bumpTileAt(x - 1, y);
        if (inX === DRAFT_TILE - 1 || x === (cx + 1) * chunkX - 1) bumpTileAt(x + 1, y);
        if (inY === 0) bumpTileAt(x, y - 1);
        if (inY === DRAFT_TILE - 1 || y === (cy + 1) * chunkY - 1) bumpTileAt(x, y + 1);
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
    if (edit.remap) {
      this.remap = new Map(direction === "undo" ? edit.remap.before : edit.remap.after);
      this.remapVersion = ++this.version;
    }
    for (const chunk of edit.chunks) {
      this.countChunk(this.delta.get(chunk.key), -1);
      this.delta.apply({ label: edit.label, chunks: [chunk] }, direction);
      this.countChunk(this.delta.get(chunk.key), 1);
      this.versions.set(chunk.key, ++this.version);
    }
  }
}

/** The chunk keys that hold voxels of `plane`: the session's, and the base's loaded ones. */
export const chunksOnPlane = (editor: MaskEditor, plane: MaskPlane): string[] => {
  const { chunks } = editor.grid;
  const out: string[] = [];
  const keys = new Set(editor.delta.keys());
  if (editor.base) for (const key of editor.base.loadedKeys()) keys.add(key);
  for (const key of keys) {
    const coord = parseChunkKey(key);
    const onPlane = coord.every(
      (index, axis) =>
        axis === plane.xAxis || axis === plane.yAxis || index === Math.floor(plane.fixed[axis] / chunks[axis]),
    );
    if (onPlane) out.push(key);
  }
  return out;
};
