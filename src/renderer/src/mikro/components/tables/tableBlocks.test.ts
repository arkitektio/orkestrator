import { describe, expect, it, vi } from "vitest";

import {
  TableBlockStore,
  blockSpan,
  blocksToEvict,
  createValueStore,
  isBlockNear,
  rowWindow,
  wantedBlocks,
} from "./tableBlocks";

const keyOf = (row: Record<string, unknown>) => String(row.v);
const rows = (from: number, count: number) =>
  Array.from({ length: count }, (_, offset) => ({ v: from + offset }));

describe("blockSpan", () => {
  it("maps a row range onto the blocks it touches", () => {
    expect(blockSpan(0, 30, 256)).toEqual({ first: 0, last: 0 });
    expect(blockSpan(250, 270, 256)).toEqual({ first: 0, last: 1 });
    expect(blockSpan(512, 768, 256)).toEqual({ first: 2, last: 2 });
  });
});

describe("wantedBlocks", () => {
  it("adds one block ahead in the scroll direction", () => {
    expect(wantedBlocks({ first: 3, last: 4 }, 1, null)).toEqual([3, 4, 5]);
    expect(wantedBlocks({ first: 3, last: 4 }, -1, null)).toEqual([3, 4, 2]);
  });

  it("never asks for a block before the first or past the last", () => {
    expect(wantedBlocks({ first: 0, last: 0 }, -1, null)).toEqual([0]);
    expect(wantedBlocks({ first: 6, last: 7 }, 1, 7)).toEqual([6, 7]);
  });
});

describe("isBlockNear", () => {
  it("keeps queued blocks within the margin and drops the rest", () => {
    const span = { first: 10, last: 11 };
    expect(isBlockNear(8, span, 2)).toBe(true);
    expect(isBlockNear(13, span, 2)).toBe(true);
    expect(isBlockNear(3, span, 2)).toBe(false);
  });
});

describe("blocksToEvict", () => {
  it("drops the blocks farthest from the viewport first, never the ones in it", () => {
    expect(blocksToEvict([0, 1, 2, 9, 10, 20], { first: 9, last: 10 }, 4)).toEqual([20, 0]);
    expect(blocksToEvict([9, 10], { first: 9, last: 10 }, 1)).toEqual([]);
  });
});

describe("TableBlockStore", () => {
  it("numbers rows absolutely and finds them by index and by key", () => {
    const store = new TableBlockStore();
    store.put(2, rows(100, 3), keyOf, 4);

    expect(store.getRow(9, 4)).toEqual({ key: "101", index: 9, record: { v: 101 } });
    expect(store.getRow(0, 4)).toBeUndefined();
    expect(store.rowByKey("102")?.index).toBe(10);
    expect(store.rowsIn(7, 12, 4).map((row) => row.index)).toEqual([8, 9, 10]);
  });

  it("evicts far blocks and forgets their keys", () => {
    const store = new TableBlockStore();
    [0, 1, 2, 3].forEach((block) => store.put(block, rows(block * 10, 2), keyOf, 2));

    store.evict({ first: 3, last: 3 }, 2);

    expect(store.cachedBlocks().sort()).toEqual([2, 3]);
    expect(store.rowByKey("0")).toBeUndefined();
    expect(store.rowByKey("30")).toBeDefined();
  });

  it("notifies subscribers on change and only on the edge of fetching", () => {
    const store = new TableBlockStore();
    const listener = vi.fn();
    store.subscribe(listener);

    store.setPending(1);
    store.setPending(2);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.fetching).toBe(true);

    store.put(0, rows(0, 1), keyOf);
    store.clear();
    expect(listener).toHaveBeenCalledTimes(3);
    expect(store.getVersion()).toBe(3);
  });
});

describe("rowWindow", () => {
  const base = { headerHeight: 36, rowHeight: 33, overscan: 10 };

  it("draws the rows under the header plus overscan", () => {
    expect(rowWindow({ ...base, scrollTop: 0, viewportHeight: 366, count: 1_000 })).toEqual({
      start: 0,
      end: 20,
      visibleStart: 0,
      visibleEnd: 10,
    });
    expect(rowWindow({ ...base, scrollTop: 33_000, viewportHeight: 366, count: 1_000 })).toEqual({
      start: 990,
      end: 1_000,
      visibleStart: 1_000,
      visibleEnd: 1_000,
    });
  });

  it("never draws more than the cap, even for a box nothing bounds", () => {
    const unbounded = rowWindow({ ...base, scrollTop: 0, viewportHeight: 33 * 1_000_000, count: 1_000_000 });
    expect(unbounded.visibleEnd).toBe(200);
    expect(unbounded.end).toBe(210);
  });

  it("is plain arithmetic at any depth", () => {
    const deep = rowWindow({ ...base, scrollTop: 33 * 900_000, viewportHeight: 366, count: 1_000_000 });
    expect(deep.visibleStart).toBe(900_000);
    expect(deep.end - deep.start).toBe(30);
  });
});

describe("createValueStore", () => {
  it("notifies only on a real change", () => {
    const store = createValueStore({ start: 0, end: 0 }, (a, b) => a.start === b.start && a.end === b.end);
    const listener = vi.fn();
    store.subscribe(listener);
    store.set({ start: 0, end: 0 });
    store.set({ start: 1, end: 5 });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.get()).toEqual({ start: 1, end: 5 });
  });
});
