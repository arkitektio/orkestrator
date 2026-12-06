import type { WindowRange } from "@/core/data/zarr/readArrayWindow";
import type { WindowReader, WindowStore } from "@/mikro/lib/zarr/windowReader";
import { chunkLength, chunkStrides, isAllZero, parseChunkKey } from "../grid/chunks";
import type { MaskGrid } from "../grid/maskGrid";
import type { BaseChunks } from "./maskEditor";

/**
 * The mask being edited, read chunk by chunk as the session reaches it.
 *
 * Every read goes through the shared window reader at `fidelity: "exact"`: a
 * label's ids are integers, and the default float32 promotion would merge
 * neighbouring ids above 2²⁴. A chunk arrives as the session's own layout — a
 * full `uint32` chunk of the mask grid — whatever the stored dtype, codecs or
 * sharding were; an all-background chunk is kept as `null`.
 *
 * The base dataset's axes are the grid's plus, at most, axes of extent 1 the
 * grid leaves out (a singleton channel); those are read at index 0
 * (`baseSourceFor` refuses anything else).
 */

export type BaseSource = {
  datasetId: string;
  /** Level 0's store. */
  store: WindowStore;
  /** The base dataset's axis names, in its order. */
  axisNames: readonly string[];
  /** Level 0's shape, in that order. */
  shape: readonly number[];
};

export class BaseValueError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BaseValueError";
  }
}

/** Where each grid axis sits among the base's axes; refuses a base the grid cannot stand for. */
export const baseDimsFor = (grid: MaskGrid, source: Pick<BaseSource, "axisNames" | "shape">): number[] | string => {
  const dims = grid.axes.map((axis) => source.axisNames.indexOf(axis.name));
  if (dims.some((dim) => dim < 0)) return "The mask's axes do not match the grid it would be edited on.";
  for (let dim = 0; dim < source.axisNames.length; dim++) {
    if (!dims.includes(dim) && source.shape[dim] !== 1) {
      return `The mask has ${source.shape[dim]} entries along "${source.axisNames[dim]}"; only one can be edited.`;
    }
  }
  if (dims.some((dim, axis) => source.shape[dim] !== grid.levels[0].shape[axis])) {
    return "The mask's shape does not match the grid it would be edited on.";
  }
  return dims;
};

const MAX_UINT32 = 0xffffffff;

/** One stored value as a mask id; refuses what cannot be one. */
const asId = (value: number | bigint): number => {
  const id = typeof value === "bigint" ? Number(value) : value;
  if (id === 0) return 0;
  if (!Number.isInteger(id) || id < 0 || id > MAX_UINT32) {
    throw new BaseValueError(
      "The mask holds values that are not object ids (negative, fractional or past 32 bits), so it cannot be edited here.",
    );
  }
  return id;
};

/**
 * Read chunk `coord` of the grid's level 0 from the base: a full chunk buffer
 * (edge chunks padded with background), or null when it holds only background.
 */
export const readBaseChunk = async (
  reader: WindowReader,
  grid: MaskGrid,
  source: BaseSource,
  dims: readonly number[],
  coord: readonly number[],
  signal?: AbortSignal,
): Promise<Uint32Array | null> => {
  const { chunks } = grid;
  const shape = grid.levels[0].shape;
  const origin = coord.map((index, axis) => index * chunks[axis]);
  const extent = origin.map((start, axis) => Math.min(chunks[axis], shape[axis] - start));
  if (extent.some((value) => value <= 0)) return null;
  const ranges: WindowRange[] = source.axisNames.map((_, dim) => {
    const axis = dims.indexOf(dim);
    return axis < 0 ? { start: 0, stop: 1 } : { start: origin[axis], stop: origin[axis] + extent[axis] };
  });
  const window = await reader.read(source.store, ranges, { signal, fidelity: "exact" });
  return windowToChunk(window, grid, dims, extent);
};

/** A decoded window (the chunk's extent, in the base's axis order) → a full grid chunk. */
export const windowToChunk = (
  window: { strides: readonly number[]; data: ArrayLike<number | bigint> },
  grid: MaskGrid,
  dims: readonly number[],
  extent: readonly number[],
): Uint32Array | null => {
  const out = new Uint32Array(chunkLength(grid.chunks));
  const outStrides = chunkStrides(grid.chunks);
  const inStrides = dims.map((dim) => window.strides[dim]);
  const rank = extent.length;
  const last = rank - 1;
  const data = window.data;
  const index = new Array<number>(rank).fill(0);
  let any = false;
  for (;;) {
    let source = 0;
    let target = 0;
    for (let axis = 0; axis < last; axis++) {
      source += index[axis] * inStrides[axis];
      target += index[axis] * outStrides[axis];
    }
    for (let i = 0; i < extent[last]; i++) {
      const id = asId(data[source + i * inStrides[last]]);
      if (id !== 0) {
        out[target + i * outStrides[last]] = id;
        any = true;
      }
    }
    let axis = last - 1;
    while (axis >= 0) {
      index[axis]++;
      if (index[axis] < extent[axis]) break;
      index[axis] = 0;
      axis--;
    }
    if (axis < 0) break;
  }
  return any ? out : null;
};

/** How many chunks load at once. */
const PARALLEL_READS = 6;
/** What the loaded (and not edited) chunks may hold before the least recently wanted go. */
const DEFAULT_BUDGET_BYTES = 512 * 1024 * 1024;

type Entry = { buffer: Uint32Array | null; wanted: number };

/**
 * The session's view of the base: what has loaded, what is on its way, and a
 * queue the session feeds with the chunks it is about to need (the viewport,
 * a tool's reach). Chunks the session copied into its delta are its own from
 * then on; the base's copy may be evicted like any other.
 */
export class BaseMask implements BaseChunks {
  private readonly entries = new Map<string, Entry>();
  private readonly queue: string[] = [];
  private readonly queued = new Set<string>();
  private readonly failed = new Set<string>();
  private readonly views = new Map<string, { wanted: Set<string>; overBudget: boolean }>();
  private inFlight = 0;
  private clock = 0;
  private bytes = 0;
  private abort = new AbortController();
  private disposed = false;
  readonly dims: number[];
  /** The highest id seen in any chunk loaded so far. */
  highestSeen = 0;

  constructor(
    readonly grid: MaskGrid,
    readonly source: BaseSource,
    private readonly reader: () => WindowReader | null,
    private readonly onArrived: (keys: string[]) => void,
    private readonly onFailed: (reason: unknown) => void,
    private readonly budgetBytes = DEFAULT_BUDGET_BYTES,
  ) {
    const dims = baseDimsFor(grid, source);
    if (typeof dims === "string") throw new BaseValueError(dims);
    this.dims = dims;
  }

  get(key: string): Uint32Array | null | undefined {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    entry.wanted = ++this.clock;
    return entry.buffer;
  }

  *loadedKeys(): Iterable<string> {
    for (const [key, entry] of this.entries) if (entry.buffer) yield key;
  }

  /** Whether a chunk is waiting or loading. */
  get pending(): number {
    return this.queue.length + this.inFlight;
  }

  /** Ask for chunks, most wanted first. Already loaded, queued or failed ones are skipped. */
  request(keys: readonly string[]): void {
    if (this.disposed) return;
    for (const key of keys) {
      const entry = this.entries.get(key);
      if (entry) {
        entry.wanted = ++this.clock;
        continue;
      }
      if (this.queued.has(key) || this.failed.has(key)) continue;
      this.queued.add(key);
      this.queue.push(key);
    }
    this.pump();
  }

  /** Drop what is queued but not started: the view moved on. */
  forgetQueued(keep: (key: string) => boolean): void {
    for (let index = this.queue.length - 1; index >= 0; index--) {
      const key = this.queue[index];
      if (keep(key)) continue;
      this.queue.splice(index, 1);
      this.queued.delete(key);
    }
  }

  /**
   * What one view wants loaded, most wanted first, replacing what it wanted
   * before. Several views may look at one session (the quad's three planes):
   * a queued chunk is dropped only once NO view wants it, so one panel's pan
   * never takes back what another is waiting for.
   */
  want(view: string, keys: readonly string[]): void {
    this.views.set(view, { wanted: new Set(keys), overBudget: false });
    this.forgetQueued((key) => this.wantedByAView(key));
    this.request(keys);
  }

  /** A view takes in more than it may ask for: it asks for nothing new, and keeps what it had asked for. */
  overBudget(view: string): void {
    const entry = this.views.get(view);
    if (entry) entry.overBudget = true;
    else this.views.set(view, { wanted: new Set(), overBudget: true });
  }

  /** Whether some view is past its budget: what the "zoom in" line stands for. */
  get anyOverBudget(): boolean {
    for (const entry of this.views.values()) if (entry.overBudget) return true;
    return false;
  }

  /** A view closed: what only it was waiting for is dropped. */
  release(view: string): void {
    if (!this.views.delete(view)) return;
    this.forgetQueued((key) => this.wantedByAView(key));
  }

  private wantedByAView(key: string): boolean {
    for (const entry of this.views.values()) if (entry.wanted.has(key)) return true;
    return false;
  }

  /** Every chunk failed so far gets another chance (the reader came back). */
  retryFailed(): void {
    this.failed.clear();
  }

  dispose(): void {
    this.disposed = true;
    this.abort.abort();
    this.entries.clear();
    this.queue.length = 0;
    this.queued.clear();
    this.views.clear();
  }

  private pump(): void {
    const reader = this.reader();
    if (!reader) return;
    while (this.inFlight < PARALLEL_READS && this.queue.length > 0) {
      const key = this.queue.shift()!;
      this.inFlight++;
      void this.load(reader, key);
    }
  }

  private async load(reader: WindowReader, key: string): Promise<void> {
    try {
      const buffer = await readBaseChunk(reader, this.grid, this.source, this.dims, parseChunkKey(key), this.abort.signal);
      if (this.disposed) return;
      const kept = buffer && !isAllZero(buffer) ? buffer : null;
      if (kept) {
        for (let index = 0; index < kept.length; index++) if (kept[index] > this.highestSeen) this.highestSeen = kept[index];
        this.bytes += kept.byteLength;
      }
      this.entries.set(key, { buffer: kept, wanted: ++this.clock });
      this.evict();
      this.onArrived([key]);
    } catch (reason) {
      if (this.disposed) return;
      this.failed.add(key);
      this.onFailed(reason);
    } finally {
      this.queued.delete(key);
      this.inFlight--;
      if (!this.disposed) this.pump();
    }
  }

  private evict(): void {
    if (this.bytes <= this.budgetBytes) return;
    const byAge = [...this.entries].filter(([, entry]) => entry.buffer).sort((a, b) => a[1].wanted - b[1].wanted);
    for (const [key, entry] of byAge) {
      if (this.bytes <= this.budgetBytes * 0.8) break;
      this.bytes -= entry.buffer!.byteLength;
      this.entries.delete(key);
    }
  }
}
