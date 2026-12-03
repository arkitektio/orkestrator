import { describe, expect, it } from "vitest";

import {
  chunkGridShape,
  chunkKey,
  chunkStrides,
  chunksInBox,
  locateVoxel,
  parseChunkKey,
  zarrChunkPath,
} from "./chunks";
import { maskGridFromImage } from "./maskGrid";
import { modeDownsampleChunk, staleParentChunks } from "./modeDownsample";

describe("chunks", () => {
  it("addresses voxels in C order", () => {
    const chunks = [2, 4, 4];
    expect(chunkStrides(chunks)).toEqual([16, 4, 1]);
    expect(locateVoxel([3, 5, 9], chunks)).toEqual({ coord: [1, 1, 2], offset: 1 * 16 + 1 * 4 + 1 });
    expect(chunkGridShape([5, 8, 9], chunks)).toEqual([3, 2, 3]);
    expect(parseChunkKey(chunkKey([1, 0, 2]))).toEqual([1, 0, 2]);
    expect(zarrChunkPath([1, 0, 2])).toBe("c/1/0/2");
  });

  it("lists the chunks a box touches, clipped to the array", () => {
    expect(chunksInBox([0, 3], [5, 9], [8, 8], [4, 4])).toEqual([
      [0, 0],
      [0, 1],
      [1, 0],
      [1, 1],
    ]);
    expect(chunksInBox([-3, -3], [1, 1], [8, 8], [4, 4])).toEqual([[0, 0]]);
    expect(chunksInBox([9, 0], [12, 4], [8, 8], [4, 4])).toEqual([]);
  });
});

describe("maskGridFromImage", () => {
  const axes = [
    { name: "t", type: "TIME" },
    { name: "c", type: "CHANNEL" },
    { name: "z", type: "SPACE" },
    { name: "y", type: "SPACE" },
    { name: "x", type: "SPACE" },
  ];

  it("drops the channel, keeps time with a chunk of 1, and follows the image's pyramid", () => {
    const grid = maskGridFromImage({
      axes,
      levelShapes: [
        [3, 2, 5, 37, 37],
        [3, 2, 5, 19, 19],
        [3, 2, 5, 10, 10],
      ],
      chunks: [1, 1, 8, 64, 64],
    });
    expect(grid.axes.map((axis) => axis.name)).toEqual(["t", "z", "y", "x"]);
    expect(grid.chunks).toEqual([1, 5, 37, 37]);
    expect(grid.levels.map((level) => level.shape)).toEqual([
      [3, 5, 37, 37],
      [3, 5, 19, 19],
      [3, 5, 10, 10],
    ]);
    expect(grid.levels[1]).toMatchObject({ step: [1, 1, 2, 2], scale: [1, 1, 2, 2], translation: [0, 0, 0.5, 0.5] });
    expect(grid.levels[2]).toMatchObject({ step: [1, 1, 2, 2], scale: [1, 1, 4, 4], translation: [0, 0, 1.5, 1.5] });
  });

  it("keeps a level's shape within what mikro accepts (floor or ceil of shape0 / scale)", () => {
    const grid = maskGridFromImage({
      axes: axes.slice(2),
      levelShapes: [
        [7, 1001, 999],
        [7, 500, 499],
        [7, 250, 249],
        [7, 125, 124],
      ],
      chunks: [7, 256, 256],
    });
    for (const level of grid.levels) {
      level.shape.forEach((extent, axis) => {
        const exact = grid.levels[0].shape[axis] / level.scale[axis];
        expect([Math.floor(exact), Math.ceil(exact)]).toContain(extent);
      });
    }
  });

  it("skips image levels that do not coarsen space and rounds odd factors to integers", () => {
    const grid = maskGridFromImage({
      axes: axes.slice(2),
      levelShapes: [
        [4, 100, 100],
        [4, 100, 100],
        [4, 33, 33],
      ],
      chunks: [4, 64, 64],
    });
    expect(grid.levels.map((level) => level.factor)).toEqual([
      [1, 1, 1],
      [1, 3, 3],
    ]);
  });

  it("refuses an image with fewer than two spatial axes", () => {
    expect(() =>
      maskGridFromImage({ axes: [{ name: "x", type: "SPACE" }], levelShapes: [[10]], chunks: [10] }),
    ).toThrow(/two spatial axes/);
  });
});

describe("modeDownsampleChunk", () => {
  const fromArray = (values: number[][], chunks: number[]) => {
    // A single-chunk 2D source.
    const buffer = new Uint32Array(chunks[0] * chunks[1]);
    values.forEach((row, y) => row.forEach((value, x) => (buffer[y * chunks[1] + x] = value)));
    return buffer;
  };

  it("takes the most frequent id of each block, ties to non-zero then the lower id", () => {
    const chunks = [4, 4];
    const source = fromArray(
      [
        [1, 1, 2, 0],
        [1, 3, 2, 0],
        [0, 0, 5, 4],
        [7, 0, 4, 5],
      ],
      chunks,
    );
    const out = modeDownsampleChunk({
      coord: [0, 0],
      chunks,
      shape: [2, 2],
      sourceShape: [4, 4],
      step: [2, 2],
      source: (coord) => (coord[0] === 0 && coord[1] === 0 ? source : null),
    });
    // [1,1,1,3] -> 1; [2,0,2,0] -> tie 2 vs 0 -> 2; [0,0,7,0] -> 0; [5,4,4,5] -> tie -> 4
    expect([out[0], out[1], out[4], out[5]]).toEqual([1, 2, 0, 4]);
    // Outside level L's extent stays fill.
    expect(out[2]).toBe(0);
  });

  it("votes over a partial block at an odd edge and reads across source chunks", () => {
    const chunks = [2, 2];
    // Source 3x3 in four 2x2 chunks; id 9 fills the last row/column.
    const sourceShape = [3, 3];
    const value = (y: number, x: number) => (y === 2 || x === 2 ? 9 : 1);
    const source = (coord: readonly number[]) => {
      const buffer = new Uint32Array(4);
      for (let y = 0; y < 2; y++)
        for (let x = 0; x < 2; x++) {
          const gy = coord[0] * 2 + y;
          const gx = coord[1] * 2 + x;
          if (gy < 3 && gx < 3) buffer[y * 2 + x] = value(gy, gx);
        }
      return buffer;
    };
    const out = modeDownsampleChunk({ coord: [0, 0], chunks, shape: [2, 2], sourceShape, step: [2, 2], source });
    expect(Array.from(out)).toEqual([1, 9, 9, 9]);
  });

  it("marks every parent chunk a changed child chunk overlaps", () => {
    // chunks of 4, step 2: child chunk 1 covers voxels 4..8 -> parent voxels 2..4 -> parent chunk 0
    expect(staleParentChunks([[1, 3]], [4, 4], [2, 2], [8, 8])).toEqual([[0, 1]]);
    // Same chunk shape on every level + an integer step: a parent chunk covers
    // exactly `step` child chunks per axis, so children collapse onto parents.
    expect(staleParentChunks([[0, 0], [1, 0], [2, 0]], [4, 4], [2, 2], [8, 8])).toEqual([
      [0, 0],
      [1, 0],
    ]);
  });
});
