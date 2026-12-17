import { describe, expect, it } from "vitest";

import { bakeToMemory } from "../commit/bakeMask";
import { datasetSource, maskDatasetInput } from "../commit/maskDatasetInput";
import { chunkKey, chunkLength } from "../grid/chunks";
import { maskGridFromImage } from "../grid/maskGrid";
import { correctedOn } from "./maskImage";
import { PROVISIONAL_ID_BASE } from "../store/ids";
import { createMaskDesignStore } from "../store/maskDesignStore";
import { strokeSegment } from "../tools/apply";
import { BaseValueError, baseDimsFor, windowToChunk } from "./baseMask";
import { MaskEditor, UNLOADED_ID, type BaseChunks, type MaskPlane } from "./maskEditor";
import * as zarr from "zarrita";

// (y, x) 8 x 8, chunks 4 x 4, one halving.
const grid = maskGridFromImage({
  axes: [
    { name: "y", type: "SPACE" },
    { name: "x", type: "SPACE" },
  ],
  levelShapes: [
    [8, 8],
    [4, 4],
  ],
  chunks: [4, 4],
});
const plane: MaskPlane = { xAxis: 1, yAxis: 0, fixed: [0, 0] };
const LENGTH = chunkLength(grid.chunks);

/** A base where chunk (0, 0) is object 5 everywhere, (0, 1) is empty, (1, *) not loaded. */
const fakeBase = (loaded: Map<string, Uint32Array | null>): BaseChunks => ({
  get: (key) => (loaded.has(key) ? loaded.get(key)! : undefined),
  *loadedKeys() {
    for (const [key, buffer] of loaded) if (buffer) yield key;
  },
});

describe("editing over a base that loads chunk by chunk", () => {
  const loaded = () =>
    new Map<string, Uint32Array | null>([
      [chunkKey([0, 0]), new Uint32Array(LENGTH).fill(5)],
      [chunkKey([0, 1]), null],
    ]);

  it("reads the base through, and never writes where it has not loaded", () => {
    const editor = new MaskEditor(grid, fakeBase(loaded()));
    const access = editor.plane(plane);
    expect(access.read(1, 1)).toBe(5);
    expect(access.read(5, 1)).toBe(0);
    expect(access.read(1, 5)).toBe(UNLOADED_ID);
    expect(editor.missing(plane, { minX: 0, minY: 0, maxX: 7, maxY: 7 }).sort()).toEqual(["1.0", "1.1"]);

    editor.begin("Erase");
    // A stroke across a loaded and an unloaded chunk: only the loaded half lands.
    strokeSegment(editor, plane, [1.5, 2.5], [1.5, 5.5], "erase", { radius: 0.5, activeId: 5, protectOthers: false });
    editor.end();
    expect(editor.refused).toBeGreaterThan(0);
    expect(editor.delta.has("1.0")).toBe(false);
    expect(editor.plane(plane).read(1, 2)).toBe(0);
    // The rest of chunk (0, 0) is still the base's object.
    expect(editor.plane(plane).read(3, 0)).toBe(5);
  });

  it("counts a base copy when it enters the session and when an undo takes it out", () => {
    const editor = new MaskEditor(grid, fakeBase(loaded()));
    editor.begin("Erase");
    editor.plane(plane).write(0, 0, 0);
    editor.end();
    expect(editor.voxelCounts().get(5)).toBe(LENGTH - 1);
    editor.undo();
    expect(editor.voxelCounts().size).toBe(0);
    editor.redo();
    expect(editor.voxelCounts().get(5)).toBe(LENGTH - 1);
  });
});

describe("base values", () => {
  it("lays a window into a full chunk, whatever the stored type, and refuses what is not an id", () => {
    const g = maskGridFromImage({
      axes: [
        { name: "y", type: "SPACE" },
        { name: "x", type: "SPACE" },
      ],
      levelShapes: [[6, 6]],
      chunks: [4, 4],
    });
    // A (c=1, y, x) base, int64; the edge chunk (1, 1) holds 2 x 2 voxels, padded to 4 x 4.
    const dims = baseDimsFor(g, { axisNames: ["c", "y", "x"], shape: [1, 6, 6] });
    expect(dims).toEqual([1, 2]);
    const data = BigInt64Array.from([1n, 2n, 3n, 4n]);
    const chunk = windowToChunk({ strides: [4, 2, 1], data }, g, dims as number[], [2, 2])!;
    expect(Array.from(chunk.subarray(0, 8))).toEqual([1, 2, 0, 0, 3, 4, 0, 0]);
    expect(Array.from(chunk.subarray(8))).toEqual(new Array(8).fill(0));
    expect(windowToChunk({ strides: [4, 2, 1], data: new Int32Array(4) }, g, [1, 2], [2, 2])).toBeNull();
    expect(() => windowToChunk({ strides: [4, 2, 1], data: Int32Array.from([0, -1, 0, 0]) }, g, [1, 2], [2, 2])).toThrow(
      BaseValueError,
    );
    expect(baseDimsFor(g, { axisNames: ["c", "y", "x"], shape: [2, 6, 6] })).toMatch(/only one/);
  });
});

const readLevel0 = async (files: Map<string, Uint8Array>) => {
  const store = { get: async (key: string) => files.get(key.replace(/^\//, "")) };
  const array = await zarr.open.v3(zarr.root(store), { kind: "array" });
  return (await zarr.get(array)).data as Uint32Array;
};

describe("baking an edited mask", () => {
  const baseChunks = new Map<string, Uint32Array>([
    [chunkKey([0, 0]), new Uint32Array(LENGTH).fill(5)],
    [chunkKey([1, 1]), new Uint32Array(LENGTH).fill(9)],
  ]);
  const base = { read: async (coord: readonly number[]) => baseChunks.get(chunkKey(coord)) ?? null };

  it("is the base with the session's chunks over it, new objects numbered after the base's highest id", async () => {
    const edited = new Uint32Array(LENGTH).fill(5);
    edited[0] = 0; // erased one voxel of object 5
    const fresh = new Uint32Array(LENGTH);
    fresh[5] = PROVISIONAL_ID_BASE + 1; // a second new object, drawn first
    fresh[6] = PROVISIONAL_ID_BASE;
    const { levels, summary } = await bakeToMemory({
      grid,
      chunks: new Map([
        [chunkKey([0, 0]), edited],
        [chunkKey([0, 1]), fresh],
      ]),
      base,
    });
    expect(summary.baseMax).toBe(9);
    expect([...summary.renumbering]).toEqual([
      [PROVISIONAL_ID_BASE, 10],
      [PROVISIONAL_ID_BASE + 1, 11],
    ]);
    const data = await readLevel0(levels[0].files);
    expect(data[0]).toBe(0);
    expect(data[1]).toBe(5);
    // Chunk (0, 1) covers y 0..3, x 4..7: its in-chunk (1, 1) and (1, 2) are voxels (1, 5) and (1, 6).
    expect(data[1 * 8 + 5]).toBe(11);
    expect(data[1 * 8 + 6]).toBe(10);
    // The untouched base chunk came through.
    expect(data[7 * 8 + 7]).toBe(9);
    expect(levels[1].files.size).toBeGreaterThan(1);
  });

  it("refuses new objects when the base already uses the provisional range", async () => {
    const fresh = new Uint32Array(LENGTH);
    fresh[0] = PROVISIONAL_ID_BASE;
    const crowded = { read: async () => new Uint32Array(LENGTH).fill(PROVISIONAL_ID_BASE + 3) };
    await expect(bakeToMemory({ grid, chunks: new Map([[chunkKey([0, 0]), fresh]]), base: crowded })).rejects.toThrow(
      /ids in the range/,
    );
  });

  it("reads nothing for a new mask", async () => {
    const painted = new Uint32Array(LENGTH).fill(2);
    const { levels } = await bakeToMemory({ grid, chunks: new Map([[chunkKey([1, 0]), painted]]), base: null });
    expect([...levels[0].files.keys()].sort()).toEqual(["c/1/0", "zarr.json"]);
  });

  it("names the image first and the edited mask after it, or the mask alone", () => {
    const both = maskDatasetInput({ grid, levelStores: ["a", "b"], image: datasetSource("img", "traced_on"), baseDatasetId: "old" });
    expect(both.judgedFrom).toEqual([
      expect.objectContaining({ dataset: "img", role: "traced_on", valueRelation: "CATEGORIZED" }),
      { kind: "DATASET", dataset: "old", role: "corrected" },
    ]);
    const alone = maskDatasetInput({ grid, levelStores: ["a", "b"], image: null, baseDatasetId: "old" });
    expect(alone.judgedFrom).toEqual([
      expect.objectContaining({ dataset: "old", role: "corrected", valueRelation: "CATEGORIZED" }),
    ]);
  });

  it("names the image shown or picked at commit by its lens, and claims no role for one not looked at", () => {
    const layer = (id: string, visible = true, dataset = "img") => ({
      id,
      visible,
      lens: { id: `lens-${id}`, slices: [{ axis: "c" }], dataset: { id: dataset } },
    });
    const lensOf = (id: string) => ({ kind: "LENS", lens: `lens-${id}`, role: "traced_on" });
    expect(correctedOn([layer("a", false), layer("b")], grid, "a")).toEqual(lensOf("b"));
    expect(correctedOn([layer("a"), layer("b")], grid, "b")).toEqual(lensOf("b"));
    expect(correctedOn([layer("a"), layer("b")], grid, null)).toEqual({ kind: "DATASET", dataset: "img", role: "traced_on" });
    expect(correctedOn([layer("a"), layer("b", true, "other")], grid, null)).toEqual({ kind: "DATASET", dataset: "img" });
    expect(correctedOn([layer("a", false)], grid, null)).toEqual({ kind: "DATASET", dataset: "img" });
    expect(correctedOn([], grid, null)).toBeNull();
  });
});

describe("ids while editing", () => {
  it("numbers new objects in the provisional range, and a picked base object does not move them", () => {
    const store = createMaskDesignStore();
    store.getState().start({
      mode: "edit",
      sourceLayerId: "mask",
      sourceLabel: "mask",
      imageLayerId: null,
      image: null,
      grid,
      base: { datasetId: "d", layerId: "mask", store: { id: "s", key: "k" }, axisNames: ["y", "x"], shape: [8, 8] },
    });
    expect(store.getState().activeId).toBe(PROVISIONAL_ID_BASE);
    store.getState().setActiveId(500);
    store.getState().newId();
    expect(store.getState().activeId).toBe(PROVISIONAL_ID_BASE + 1);
    store.getState().end();
  });

  it("lets a correction change the mask's own objects; a new mask keeps them apart", () => {
    const store = createMaskDesignStore();
    const start = (mode: "edit" | "create") =>
      store.getState().start({
        mode,
        sourceLayerId: "mask",
        sourceLabel: "mask",
        imageLayerId: null,
        image: null,
        grid,
        base: mode === "edit" ? { datasetId: "d", layerId: "mask", store: { id: "s", key: "k" }, axisNames: ["y", "x"], shape: [8, 8] } : null,
      });
    start("edit");
    expect(store.getState().protectOthers).toBe(false);
    store.getState().end();
    start("create");
    expect(store.getState().protectOthers).toBe(true);
    store.getState().end();
  });
});

describe("merging and deleting objects", () => {
  const twoObjects = () => {
    const editor = new MaskEditor(grid);
    editor.begin("Paint");
    const access = editor.plane(plane);
    access.write(0, 0, 1);
    access.write(1, 0, 1);
    access.write(5, 5, 2);
    access.write(6, 5, 3);
    editor.end();
    return editor;
  };

  it("reads a merged object as its target and a deleted one as background, across chunks, and undoes", () => {
    const editor = twoObjects();
    expect(editor.merge([2], 1)).toBe(true);
    const access = editor.plane(plane);
    expect(access.read(5, 5)).toBe(1);
    expect(editor.voxelCounts()).toEqual(new Map([[1, 3], [3, 1]]));
    // Deleting the merged one deletes the object it became: both.
    expect(editor.remove([2])).toBe(true);
    expect(editor.plane(plane).read(0, 0)).toBe(0);
    expect(editor.plane(plane).read(5, 5)).toBe(0);
    expect(editor.voxelCounts()).toEqual(new Map([[3, 1]]));
    expect(editor.undoLabel).toBe("Delete");
    editor.undo();
    expect(editor.plane(plane).read(5, 5)).toBe(1);
    editor.undo();
    expect(editor.plane(plane).read(5, 5)).toBe(2);
    editor.redo();
    expect(editor.plane(plane).read(5, 5)).toBe(1);
    // Nothing to do: no undo step.
    expect(editor.merge([1], 1)).toBe(false);
  });

  it("bakes through the map, and protect judges what a voxel reads as", async () => {
    const editor = twoObjects();
    editor.merge([3], 2);
    editor.begin("Paint");
    // Protecting others, paint with 2 may go over 3: it reads as 2 now.
    editor.plane(plane).write(6, 5, 2, (old) => old === 0 || old === 2);
    editor.end();
    expect(editor.plane(plane).read(6, 5)).toBe(2);
    editor.remove([1]);
    const { levels } = await bakeToMemory({ grid, chunks: editor.snapshot(), remap: editor.idRemap(), base: null });
    expect([...levels[0].files.keys()].sort()).toEqual(["c/1/1", "zarr.json"]);
  });
});
