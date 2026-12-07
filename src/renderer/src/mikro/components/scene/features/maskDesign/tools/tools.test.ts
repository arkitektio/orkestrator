import { describe, expect, it } from "vitest";

import { maskGridFromImage } from "../grid/maskGrid";
import { MaskEditor, type MaskPlane } from "../session/maskEditor";
import { fillAt, lassoFill, pickAt, strokeSegment } from "./apply";
import { capsuleVoxels, floodVoxels, polygonVoxels } from "./raster";
import { MASK_TOOLS, RESERVED_SCENE_KEYS, maskToolByKey } from "./registry";

const collect = (run: (visit: (x: number, y: number) => void) => void) => {
  const out = new Set<string>();
  run((x, y) => out.add(`${x},${y}`));
  return out;
};

describe("raster", () => {
  const size = { width: 20, height: 20 };

  it("a dab covers the voxels whose centres are within the radius", () => {
    // Centred on voxel (5, 5): centres at integer offsets, |d|² ≤ 4 → 13 voxels.
    const disc = collect((visit) => capsuleVoxels([5.5, 5.5], [5.5, 5.5], 2, size, visit));
    expect(disc.size).toBe(13);
    expect(disc.has("5,5") && disc.has("3,5") && disc.has("5,7")).toBe(true);
    expect(disc.has("4,4") && !disc.has("3,3")).toBe(true);
  });

  it("the smallest brush still paints the voxel under the pointer", () => {
    expect([...collect((visit) => capsuleVoxels([2.9, 7.1], [2.9, 7.1], 0.1, size, visit))]).toEqual(["2,7"]);
  });

  it("a fast stroke leaves no gap between samples", () => {
    const line = collect((visit) => capsuleVoxels([0.5, 0.5], [10.5, 0.5], 0.5, size, visit));
    for (let x = 0; x <= 10; x++) expect(line.has(`${x},0`)).toBe(true);
  });

  it("clips to the plane", () => {
    const corner = collect((visit) => capsuleVoxels([0, 0], [0, 0], 3, size, visit));
    for (const key of corner) expect(key.split(",").every((value) => Number(value) >= 0)).toBe(true);
  });

  it("a lasso fills the voxels whose centres it encloses", () => {
    const square = collect((visit) =>
      polygonVoxels(
        [
          [2, 2],
          [6, 2],
          [6, 5],
          [2, 5],
        ],
        size,
        visit,
      ),
    );
    expect(square.size).toBe(4 * 3);
    expect(square.has("2,2") && square.has("5,4") && !square.has("6,2") && !square.has("2,5")).toBe(true);
  });

  it("a flood stays inside its region and says when it runs out", () => {
    // A wall at x = 5 splits the plane.
    const read = (x: number) => (x === 5 ? 9 : 0);
    const bounds = { minX: 0, minY: 0, maxX: 9, maxY: 9 };
    const left = collect((visit) => floodVoxels([1, 1], read, bounds, 1000, visit));
    expect(left.size).toBe(50);
    expect([...left].every((key) => Number(key.split(",")[0]) < 5)).toBe(true);
    let visited = 0;
    expect(floodVoxels([1, 1], read, bounds, 10, () => visited++)).toEqual({ filled: 10, truncated: true });
    expect(visited).toBe(10);
  });

  it("a region reaching a window's open edge counts as open", () => {
    const bounds = { minX: 0, minY: 0, maxX: 9, maxY: 9 };
    const closed = floodVoxels([1, 1], () => 0, bounds, 1000, () => {}, { minX: false });
    expect(closed).toEqual({ filled: 100, truncated: false });
    expect(floodVoxels([1, 1], () => 0, bounds, 1000, () => {}, { maxX: true }).truncated).toBe(true);
  });
});

describe("tools on the editor", () => {
  // (t, y, x) 2 x 16 x 16 in 8 x 8 chunks: a plane crosses four chunks.
  const grid = maskGridFromImage({
    axes: [
      { name: "t", type: "TIME" },
      { name: "y", type: "SPACE" },
      { name: "x", type: "SPACE" },
    ],
    levelShapes: [[2, 16, 16]],
    chunks: [1, 8, 8],
  });
  const plane: MaskPlane = { xAxis: 2, yAxis: 1, fixed: [1, 0, 0] };
  const brush = { radius: 1.5, activeId: 3, protectOthers: true };

  it("paint, then protect: another object's voxels stay", () => {
    const editor = new MaskEditor(grid);
    editor.begin("Paint");
    strokeSegment(editor, plane, [7.5, 7.5], [8.5, 7.5], "paint", brush);
    editor.end();
    const painted = editor.voxelCounts().get(3)!;
    expect(painted).toBeGreaterThan(4);
    // Spans the chunk border at x = 8.
    expect([...editor.delta.keys()].sort()).toEqual(["1.0.0", "1.0.1", "1.1.0", "1.1.1"]);

    editor.begin("Paint");
    strokeSegment(editor, plane, [8.5, 7.5], [8.5, 7.5], "paint", { ...brush, activeId: 4 });
    editor.end();
    expect(editor.voxelCounts().get(3)).toBe(painted);
    expect(pickAt(editor, plane, [8.5, 7.5])).toBe(3);

    editor.begin("Paint");
    strokeSegment(editor, plane, [8.5, 7.5], [8.5, 7.5], "paint", { ...brush, activeId: 4, protectOthers: false });
    editor.end();
    expect(pickAt(editor, plane, [8.5, 7.5])).toBe(4);
    expect(editor.voxelCounts().get(3)! + editor.voxelCounts().get(4)!).toBeGreaterThanOrEqual(painted);
  });

  it("undo and redo restore voxels and counts; a cancelled edit leaves nothing", () => {
    const editor = new MaskEditor(grid);
    editor.begin("Lasso");
    lassoFill(editor, plane, [
      [1, 1],
      [5, 1],
      [5, 5],
      [1, 5],
    ], { activeId: 2, protectOthers: true });
    expect(editor.end()).toBe(true);
    expect(editor.voxelCounts().get(2)).toBe(16);
    expect(editor.undo()).toBe("Lasso");
    expect(editor.voxelCounts().size).toBe(0);
    expect(pickAt(editor, plane, [2.5, 2.5])).toBe(0);
    expect(editor.redo()).toBe("Lasso");
    expect(editor.voxelCounts().get(2)).toBe(16);

    editor.begin("Erase");
    strokeSegment(editor, plane, [2.5, 2.5], [2.5, 2.5], "erase", { radius: 5, activeId: 2, protectOthers: true });
    editor.cancel();
    expect(editor.voxelCounts().get(2)).toBe(16);
    expect(editor.undoLabel).toBe("Lasso");
  });

  it("only the plane on screen is painted: the other time point stays empty", () => {
    const editor = new MaskEditor(grid);
    editor.begin("Paint");
    strokeSegment(editor, plane, [3.5, 3.5], [3.5, 3.5], "paint", brush);
    editor.end();
    expect(pickAt(editor, { ...plane, fixed: [0, 0, 0] }, [3.5, 3.5])).toBe(0);
    expect([...editor.delta.keys()].every((key) => key.startsWith("1."))).toBe(true);
  });

  it("fills an outline, refuses an open region, and the snapshot is a copy", () => {
    const editor = new MaskEditor(grid);
    editor.begin("Paint");
    for (const [a, b] of [
      [[2.5, 2.5], [10.5, 2.5]],
      [[10.5, 2.5], [10.5, 10.5]],
      [[10.5, 10.5], [2.5, 10.5]],
      [[2.5, 10.5], [2.5, 2.5]],
    ] as const) {
      strokeSegment(editor, plane, a, b, "paint", { radius: 0.5, activeId: 1, protectOthers: true });
    }
    editor.end();
    editor.begin("Fill");
    const inside = fillAt(editor, plane, [6.5, 6.5], 1);
    editor.end();
    expect(inside).toMatchObject({ filled: 49, truncated: false });

    editor.begin("Fill");
    const outside = fillAt(editor, plane, [0.5, 0.5], 1, 100);
    expect(outside.truncated).toBe(true);
    editor.cancel();
    expect(pickAt(editor, plane, [0.5, 0.5])).toBe(0);

    // The draft redraws only the 128² tiles a step touched; an undo, every tile of its chunks.
    const before = editor.versionOf("1.0.0", plane, 0, 0);
    editor.begin("Paint");
    strokeSegment(editor, plane, [1.5, 1.5], [1.5, 1.5], "paint", { radius: 0.5, activeId: 5, protectOthers: false });
    editor.end();
    expect(editor.versionOf("1.0.0", plane, 0, 0)).toBeGreaterThan(before);
    const untouched = editor.versionOf("1.1.1", plane, 0, 0);
    editor.undo();
    expect(editor.versionOf("1.0.0", plane, 0, 0)).toBeGreaterThan(before);
    expect(editor.versionOf("1.1.1", plane, 0, 0)).toBe(untouched);

    const copy = editor.snapshot();
    copy.get("1.0.0")!.fill(0);
    expect(pickAt(editor, plane, [6.5, 6.5])).toBe(1);
  });
});

describe("mask tool registry", () => {
  it("one key per tool, none the scene's own", () => {
    const keys = MASK_TOOLS.map((tool) => tool.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const key of keys) {
      expect(key).toMatch(/^[a-z]$/);
      expect(RESERVED_SCENE_KEYS as readonly string[]).not.toContain(key);
    }
    expect(maskToolByKey("b")?.id).toBe("paint");
    expect(MASK_TOOLS.map((tool) => tool.id).sort()).toEqual(["erase", "fill", "lasso", "merge", "paint", "pick", "wand"]);
  });
});
