import { describe, expect, it } from "vitest";
import * as zarr from "zarrita";

import { chunkKey, chunkLength } from "../grid/chunks";
import { maskGridFromImage } from "../grid/maskGrid";
import { ZARR_JSON } from "../zarr/maskZarr";
import { bakeNewMask } from "./bakeMask";

const openBaked = async (files: Map<string, Uint8Array>) => {
  const store = { get: async (key: string) => files.get(key.replace(/^\//, "")) };
  const array = await zarr.open.v3(zarr.root(store), { kind: "array" });
  const all = await zarr.get(array);
  return { array, data: all.data as Uint32Array };
};

describe("bakeNewMask", () => {
  // A (c, y, x) image of 16 x 16 with one halving: the mask is (y, x) 16 x 16 + 8 x 8.
  const grid = maskGridFromImage({
    axes: [
      { name: "c", type: "CHANNEL" },
      { name: "y", type: "SPACE" },
      { name: "x", type: "SPACE" },
    ],
    levelShapes: [
      [2, 16, 16],
      [2, 8, 8],
    ],
    chunks: [1, 4, 4],
  });

  it("writes only chunks holding an object, on every level, and reads back exactly", async () => {
    const painted = new Uint32Array(chunkLength(grid.chunks)).fill(7); // all of chunk (1, 2): y 4..7, x 8..11
    const chunks = new Map<string, Uint32Array>([
      [chunkKey([1, 2]), painted],
      [chunkKey([0, 0]), new Uint32Array(chunkLength(grid.chunks))], // touched, then erased
      [chunkKey([9, 9]), new Uint32Array(chunkLength(grid.chunks)).fill(3)], // outside the grid
    ]);
    const levels = await bakeNewMask({ grid, chunks });

    expect(levels.map((level) => level.shape)).toEqual([
      [16, 16],
      [8, 8],
    ]);
    expect([...levels[0].files.keys()].sort()).toEqual(["c/1/2", ZARR_JSON]);
    // y 4..7 / x 8..11 halve to y 2..3 / x 4..5: parent chunk (0, 1).
    expect([...levels[1].files.keys()].sort()).toEqual(["c/0/1", ZARR_JSON]);

    const level0 = await openBaked(levels[0].files);
    expect(level0.array.shape).toEqual([16, 16]);
    let set = 0;
    level0.data.forEach((value, index) => {
      if (value === 0) return;
      set++;
      const y = Math.floor(index / 16);
      const x = index % 16;
      expect(value).toBe(7);
      expect(y >= 4 && y < 8 && x >= 8 && x < 12).toBe(true);
    });
    expect(set).toBe(16);

    const level1 = await openBaked(levels[1].files);
    const at = (y: number, x: number) => level1.data[y * 8 + x];
    expect([at(2, 4), at(2, 5), at(3, 4), at(3, 5)]).toEqual([7, 7, 7, 7]);
    expect(level1.data.reduce((total, value) => total + (value ? 1 : 0), 0)).toBe(4);

    const metadata = JSON.parse(new TextDecoder().decode(levels[1].files.get(ZARR_JSON)));
    expect(metadata).toMatchObject({ shape: [8, 8], dimension_names: ["y", "x"], fill_value: 0, data_type: "uint32" });
  });

  it("writes just the metadata for an empty session", async () => {
    const levels = await bakeNewMask({ grid, chunks: new Map() });
    expect(levels.map((level) => [...level.files.keys()])).toEqual([[ZARR_JSON], [ZARR_JSON]]);
    expect(levels[0].chunkCount).toBe(0);
  });

  it("stops when cancelled", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(bakeNewMask({ grid, chunks: new Map(), signal: controller.signal })).rejects.toThrow(/cancelled/);
  });
});
