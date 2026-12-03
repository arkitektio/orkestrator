/**
 * The session's edits: full level-0 chunk buffers, copy-on-write over the
 * base (or over background, for a new mask), and the undo record of a gesture.
 *
 * A gesture touches a handful of chunks. Its undo entry keeps each touched
 * chunk's before and after run-length encoded — a mask is long runs of one id,
 * so a 64³ chunk's record is usually a few hundred bytes, not a megabyte.
 * `before: null` means the chunk was not in the delta yet (it read through to
 * the base); undoing removes it again rather than pinning a copy of the base.
 */

/** [value, run, value, run, …] */
export const encodeRle = (buffer: Uint32Array): Uint32Array => {
  if (buffer.length === 0) return new Uint32Array(0);
  const pairs: number[] = [];
  let value = buffer[0];
  let run = 1;
  for (let index = 1; index < buffer.length; index++) {
    if (buffer[index] === value) {
      run++;
    } else {
      pairs.push(value, run);
      value = buffer[index];
      run = 1;
    }
  }
  pairs.push(value, run);
  return Uint32Array.from(pairs);
};

export const decodeRle = (rle: Uint32Array, length: number): Uint32Array => {
  const out = new Uint32Array(length);
  let at = 0;
  for (let pair = 0; pair < rle.length; pair += 2) {
    out.fill(rle[pair], at, at + rle[pair + 1]);
    at += rle[pair + 1];
  }
  if (at !== length) throw new Error(`Run-length record covers ${at} voxels, expected ${length}.`);
  return out;
};

export type ChunkEdit = {
  key: string;
  /** RLE of the chunk before the gesture; null when it was not in the delta. */
  before: Uint32Array | null;
  /** RLE of the chunk after the gesture; null when the gesture left it out of the delta. */
  after: Uint32Array | null;
};

/**
 * One gesture's undo entry. A merge or a deletion changes no chunk: it
 * changes the session's id map (`MaskEditor.remap`), kept here whole before
 * and after — it is a handful of entries.
 */
export type DeltaEdit = {
  label: string;
  chunks: ChunkEdit[];
  remap?: { before: [number, number][]; after: [number, number][] };
};

export class ChunkDelta {
  private readonly chunks = new Map<string, Uint32Array>();

  constructor(readonly chunkLength: number) {}

  get size(): number {
    return this.chunks.size;
  }

  has(key: string): boolean {
    return this.chunks.has(key);
  }

  get(key: string): Uint32Array | undefined {
    return this.chunks.get(key);
  }

  keys(): IterableIterator<string> {
    return this.chunks.keys();
  }

  entries(): IterableIterator<[string, Uint32Array]> {
    return this.chunks.entries();
  }

  /** Put a buffer in place (its length must be the chunk length). */
  set(key: string, buffer: Uint32Array): void {
    if (buffer.length !== this.chunkLength) {
      throw new Error(`Chunk ${key} has ${buffer.length} voxels, expected ${this.chunkLength}.`);
    }
    this.chunks.set(key, buffer);
  }

  delete(key: string): void {
    this.chunks.delete(key);
  }

  /**
   * Start recording a gesture. `touch(key, load)` must be called before a
   * chunk is written: it snapshots the before, and on a chunk not yet in the
   * delta copies `load()` (the base chunk, or null for background) into it.
   */
  record(label: string): DeltaRecorder {
    return new DeltaRecorder(this, label);
  }

  /** Undo (`direction: "undo"`) or redo an edit. */
  apply(edit: DeltaEdit, direction: "undo" | "redo"): void {
    for (const chunk of edit.chunks) {
      const state = direction === "undo" ? chunk.before : chunk.after;
      if (state === null) this.chunks.delete(chunk.key);
      else this.chunks.set(chunk.key, decodeRle(state, this.chunkLength));
    }
  }
}

export class DeltaRecorder {
  private readonly before = new Map<string, Uint32Array | null>();

  constructor(
    private readonly delta: ChunkDelta,
    private readonly label: string,
  ) {}

  /** The writable buffer of `key`, created from `load()` (or zeros) on first touch. */
  touch(key: string, load: () => Uint32Array | null | undefined): Uint32Array {
    if (!this.before.has(key)) {
      const current = this.delta.get(key);
      this.before.set(key, current ? encodeRle(current) : null);
      if (!current) {
        const base = load();
        this.delta.set(key, base ? new Uint32Array(base) : new Uint32Array(this.delta.chunkLength));
      }
    }
    return this.delta.get(key)!;
  }

  /** The keys touched so far. */
  touched(): string[] {
    return [...this.before.keys()];
  }

  /** Close the gesture. Chunks that came out unchanged are left out of the record. */
  finish(): DeltaEdit {
    const chunks: ChunkEdit[] = [];
    for (const [key, before] of this.before) {
      const current = this.delta.get(key);
      const after = current ? encodeRle(current) : null;
      if (before && after && sameRle(before, after)) continue;
      chunks.push({ key, before, after });
    }
    return { label: this.label, chunks };
  }
}

const sameRle = (a: Uint32Array, b: Uint32Array): boolean => {
  if (a.length !== b.length) return false;
  for (let index = 0; index < a.length; index++) if (a[index] !== b[index]) return false;
  return true;
};
