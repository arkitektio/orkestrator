/**
 * The rows of a table dataset as a sparse sheet of fixed-size blocks.
 *
 * The grid is virtualized: it is as tall as the whole result, but only the
 * rows on screen exist in the DOM, and only the blocks those rows fall into
 * are fetched from DuckDB. Dragging the scrollbar to the middle of a
 * million-row table therefore loads the middle block, not the 4,000 blocks
 * in between. Memory stays bounded: once more than `MAX_CACHED_BLOCKS` are
 * held, the ones farthest from the viewport are dropped (and fetched again
 * if the reader scrolls back).
 *
 * Pure, with no React and no DuckDB, so the block math and the eviction rule
 * are testable on their own. The hook (`useDuckDbTable.ts`) drives it; the
 * grid reads it through `useSyncExternalStore`, so a block landing re-renders
 * the rows and nothing around them.
 */

/** Rows per DuckDB query. A screenful is ~30 rows, so one block is ~8 screens. */
export const BLOCK_SIZE = 256;

/** Blocks held at most (~10k rows). Past this the farthest are evicted. */
export const MAX_CACHED_BLOCKS = 40;

/**
 * How far (in blocks) from the wanted range a queued fetch may be and still
 * run. A fetch queued for a range the reader has since scrolled past is
 * dropped before it reaches DuckDB, so a fast drag scans only where it ends.
 */
export const BLOCK_KEEP_MARGIN = 2;

/** One row as the grid holds it: hashed and numbered once, when its block lands. */
export type TableRowEntry = {
  /** The value key (`resolveRowKey`): selections and the cell menu use it. */
  key: string;
  /** Absolute position in the current (searched, filtered, sorted) result. */
  index: number;
  record: Record<string, unknown>;
};

/** Inclusive range of block indices. */
export type BlockSpan = { first: number; last: number };

/** The blocks rows `[startRow, endRow)` fall into. */
export const blockSpan = (
  startRow: number,
  endRow: number,
  blockSize = BLOCK_SIZE,
): BlockSpan => {
  const start = Math.max(0, Math.floor(startRow));
  const end = Math.max(start + 1, Math.ceil(endRow));
  return {
    first: Math.floor(start / blockSize),
    last: Math.floor((end - 1) / blockSize),
  };
};

/**
 * The blocks to have for a span: the span itself, then one block ahead in
 * the direction the reader is scrolling (so the next screen is usually
 * already there). Clamped to `lastBlock` when the result's size is known.
 */
export const wantedBlocks = (
  span: BlockSpan,
  direction: -1 | 0 | 1,
  lastBlock: number | null,
): number[] => {
  const blocks: number[] = [];
  for (let block = span.first; block <= span.last; block += 1) blocks.push(block);
  const ahead = direction < 0 ? span.first - 1 : span.last + 1;
  blocks.push(ahead);
  return blocks.filter((block) => block >= 0 && (lastBlock === null || block <= lastBlock));
};

/** Is a block within `margin` blocks of the span? */
export const isBlockNear = (block: number, span: BlockSpan, margin = BLOCK_KEEP_MARGIN) =>
  block >= span.first - margin && block <= span.last + margin;

const distanceToSpan = (block: number, span: BlockSpan) =>
  block < span.first ? span.first - block : block > span.last ? block - span.last : 0;

/**
 * Which cached blocks to drop so that at most `max` remain: the farthest
 * from the span first. Blocks inside the span are never dropped.
 */
export const blocksToEvict = (
  cached: readonly number[],
  span: BlockSpan,
  max = MAX_CACHED_BLOCKS,
): number[] => {
  if (cached.length <= max) return [];
  return [...cached]
    .filter((block) => distanceToSpan(block, span) > 0)
    .sort((a, b) => distanceToSpan(b, span) - distanceToSpan(a, span))
    .slice(0, cached.length - max);
};

/**
 * The block cache the grid renders from. A `version` that moves on every
 * change makes it a `useSyncExternalStore` source.
 */
export class TableBlockStore {
  private blocks = new Map<number, TableRowEntry[]>();
  private byKey = new Map<string, TableRowEntry>();
  private listeners = new Set<() => void>();
  private version = 0;
  /** Block fetches queued or running, for the grid's "working" sweep. */
  private pending = 0;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getVersion = () => this.version;

  private emit() {
    this.version += 1;
    this.listeners.forEach((listener) => listener());
  }

  get fetching() {
    return this.pending > 0;
  }

  setPending(count: number) {
    if (count === this.pending) return;
    const wasFetching = this.pending > 0;
    this.pending = count;
    // Only the edge is news: the sweep shows or hides.
    if (wasFetching !== count > 0) this.emit();
  }

  has(block: number) {
    return this.blocks.has(block);
  }

  cachedBlocks() {
    return [...this.blocks.keys()];
  }

  /** The row at an absolute index, when its block is loaded. */
  getRow(index: number, blockSize = BLOCK_SIZE): TableRowEntry | undefined {
    return this.blocks.get(Math.floor(index / blockSize))?.[index % blockSize];
  }

  /** A loaded row by its value key (selection, cell menu). */
  rowByKey(key: string): TableRowEntry | undefined {
    return this.byKey.get(key);
  }

  /** Loaded rows within `[start, end)`, in order; holes are skipped. */
  rowsIn(start: number, end: number, blockSize = BLOCK_SIZE): TableRowEntry[] {
    const rows: TableRowEntry[] = [];
    for (let index = Math.max(0, start); index < end; index += 1) {
      const row = this.getRow(index, blockSize);
      if (row) rows.push(row);
    }
    return rows;
  }

  /** Store a block's records, numbering and keying each row once. */
  put(
    block: number,
    records: readonly Record<string, unknown>[],
    keyOf: (record: Record<string, unknown>) => string,
    blockSize = BLOCK_SIZE,
  ) {
    this.dropBlock(block);
    const entries = records.map((record, offset) => {
      const entry: TableRowEntry = {
        key: keyOf(record),
        index: block * blockSize + offset,
        record,
      };
      this.byKey.set(entry.key, entry);
      return entry;
    });
    this.blocks.set(block, entries);
    this.emit();
  }

  /** Drop the blocks farthest from `span` until at most `max` remain. */
  evict(span: BlockSpan, max = MAX_CACHED_BLOCKS) {
    const victims = blocksToEvict(this.cachedBlocks(), span, max);
    victims.forEach((block) => this.dropBlock(block));
    if (victims.length) this.emit();
  }

  /** Forget every row: the result they belonged to is gone. */
  clear() {
    if (this.blocks.size === 0) return;
    this.blocks.clear();
    this.byKey.clear();
    this.emit();
  }

  private dropBlock(block: number) {
    const entries = this.blocks.get(block);
    if (!entries) return;
    this.blocks.delete(block);
    entries.forEach((entry) => {
      // Byte-identical rows share a key; only forget it if it is this entry.
      if (this.byKey.get(entry.key) === entry) this.byKey.delete(entry.key);
    });
  }
}

/** A value with subscribers: the visible range, shared without re-rendering the page. */
export type ValueStore<T> = {
  get: () => T;
  set: (value: T) => void;
  subscribe: (listener: () => void) => () => void;
};

export const createValueStore = <T,>(
  initial: T,
  equal: (a: T, b: T) => boolean = Object.is,
): ValueStore<T> => {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set: (next) => {
      if (equal(value, next)) return;
      value = next;
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
};

/** Rows `[start, end)` on screen. */
export type RowRange = { start: number; end: number };

export const sameRowRange = (a: RowRange, b: RowRange) => a.start === b.start && a.end === b.end;

/**
 * Which rows a fixed-row-height sheet has on screen, and which it draws
 * (those plus `overscan` either side). Pure arithmetic — no per-row
 * measurement — so it costs the same at row 10 as at row 900,000.
 *
 * `headerHeight` is the sticky header's: it sits over the top of the
 * viewport, so the first row in view is the one under it.
 */
export type RowWindow = {
  /** First row drawn. */
  start: number;
  /** One past the last row drawn. */
  end: number;
  /** First row on screen. */
  visibleStart: number;
  /** One past the last row on screen. */
  visibleEnd: number;
};

/**
 * A ceiling on the rows drawn. A scroll box whose height nothing bounds grows
 * to the whole sheet, and would then claim every row is on screen — a
 * million rows in the DOM. Capped, such a host shows a clipped sheet instead
 * of freezing. No real screen shows more rows than this.
 */
export const MAX_VISIBLE_ROWS = 200;

export const rowWindow = ({
  scrollTop,
  viewportHeight,
  headerHeight,
  rowHeight,
  count,
  overscan,
  maxVisible = MAX_VISIBLE_ROWS,
}: {
  scrollTop: number;
  viewportHeight: number;
  headerHeight: number;
  rowHeight: number;
  count: number;
  overscan: number;
  /** Most rows on screen at once, whatever the box claims (see `MAX_VISIBLE_ROWS`). */
  maxVisible?: number;
}): RowWindow => {
  const top = Math.max(0, scrollTop);
  const visibleStart = Math.min(count, Math.floor(top / rowHeight));
  const visibleEnd = Math.min(
    count,
    visibleStart + maxVisible,
    Math.max(visibleStart, Math.ceil((top + viewportHeight - headerHeight) / rowHeight)),
  );
  return {
    start: Math.max(0, visibleStart - overscan),
    end: Math.min(count, visibleEnd + overscan),
    visibleStart,
    visibleEnd,
  };
};

export const sameRowWindow = (a: RowWindow, b: RowWindow) =>
  a.start === b.start &&
  a.end === b.end &&
  a.visibleStart === b.visibleStart &&
  a.visibleEnd === b.visibleEnd;
