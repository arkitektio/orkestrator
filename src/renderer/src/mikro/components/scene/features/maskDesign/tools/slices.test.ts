import { describe, expect, it } from "vitest";

import { maskGridFromImage } from "../grid/maskGrid";
import { colorizePlane, OUTLINE_INTERIOR } from "../render/draftColors";
import { MaskEditor, planeAtDepth, type MaskPlane } from "../session/maskEditor";
import { fillVolumeAt, strokeSegment } from "./apply";
import { nearestSliceShape, objectOnPlane, planInterpolation, shapesBetween, slicesWithObject, writeBitmap, type PlaneBitmap } from "./slices";

// (z, y, x) 12 x 40 x 40 in 4 x 16 x 16 chunks: a slice crosses chunks, and so does the stack.
const grid = maskGridFromImage({
  axes: [
    { name: "z", type: "SPACE" },
    { name: "y", type: "SPACE" },
    { name: "x", type: "SPACE" },
  ],
  levelShapes: [[12, 40, 40]],
  chunks: [4, 16, 16],
});
const Z = 0;
const slice = (z: number): MaskPlane => ({ xAxis: 2, yAxis: 1, fixed: [z, 0, 0] });

/** A filled disc of `id` on slice `z`. */
const disc = (editor: MaskEditor, z: number, centre: readonly [number, number], radius: number, id = 1) => {
  editor.begin("Paint");
  strokeSegment(editor, slice(z), centre, centre, "paint", { radius, activeId: id, protectOthers: false });
  editor.end();
};
const area = (shape: PlaneBitmap | null) => (shape ? shape.bits.reduce((sum, bit) => sum + bit, 0) : 0);
const has = (shape: PlaneBitmap | null, x: number, y: number) =>
  !!shape &&
  x >= shape.minX &&
  y >= shape.minY &&
  x < shape.minX + shape.width &&
  y < shape.minY + shape.height &&
  shape.bits[(y - shape.minY) * shape.width + (x - shape.minX)] === 1;

describe("an object across slices", () => {
  it("is found on the slices it is drawn on, across chunks of the stack", () => {
    const editor = new MaskEditor(grid);
    disc(editor, 1, [20.5, 20.5], 5);
    disc(editor, 9, [20.5, 20.5], 5);
    disc(editor, 5, [8.5, 8.5], 2, 7);
    expect(slicesWithObject(editor, slice(0), Z, 1)).toEqual([1, 9]);
    expect(slicesWithObject(editor, slice(0), Z, 7)).toEqual([5]);
    expect(slicesWithObject(editor, slice(0), Z, 3)).toEqual([]);
  });

  it("reads its shape on a slice, across the slice's chunks", () => {
    const editor = new MaskEditor(grid);
    disc(editor, 2, [16.5, 16.5], 4);
    const shape = objectOnPlane(editor, slice(2), 1)!;
    // The disc straddles the chunk corner at (16, 16).
    expect(has(shape, 13, 16)).toBe(true);
    expect(has(shape, 20, 16)).toBe(true);
    expect(has(shape, 16, 21)).toBe(false);
    expect(area(shape)).toBe(editor.voxelCounts().get(1));
    expect(objectOnPlane(editor, slice(3), 1)).toBeNull();
  });

  it("copies from the nearest slice that has it, the one below on a tie", () => {
    const editor = new MaskEditor(grid);
    disc(editor, 2, [10.5, 10.5], 3);
    disc(editor, 6, [30.5, 30.5], 3);
    expect(nearestSliceShape(editor, slice(3), Z, 1)!.from).toBe(2);
    expect(nearestSliceShape(editor, slice(5), Z, 1)!.from).toBe(6);
    expect(nearestSliceShape(editor, slice(4), Z, 1)!.from).toBe(2);
    // Its own slice does not count.
    expect(nearestSliceShape(editor, slice(2), Z, 1)!.from).toBe(6);
    expect(nearestSliceShape(editor, slice(4), Z, 9)).toBeNull();

    const source = nearestSliceShape(editor, slice(3), Z, 1)!;
    editor.begin("Copy slice");
    writeBitmap(editor, slice(3), source.shape, 1, true);
    editor.end();
    expect(area(objectOnPlane(editor, slice(3), 1))).toBe(area(source.shape));
    expect(editor.undo()).toBe("Copy slice");
    expect(objectOnPlane(editor, slice(3), 1)).toBeNull();
  });

  it("a protected copy leaves another object's voxels alone", () => {
    const editor = new MaskEditor(grid);
    disc(editor, 2, [10.5, 10.5], 3);
    disc(editor, 3, [10.5, 10.5], 1, 5);
    const source = nearestSliceShape(editor, slice(3), Z, 1)!;
    editor.begin("Copy slice");
    writeBitmap(editor, slice(3), source.shape, 1, true);
    editor.end();
    expect(editor.plane(slice(3)).read(10, 10)).toBe(5);
    expect(editor.plane(slice(3)).read(12, 10)).toBe(1);
  });
});

describe("shapes between two slices", () => {
  const square = (minX: number, minY: number, size: number): PlaneBitmap => ({
    minX,
    minY,
    width: size,
    height: size,
    bits: new Uint8Array(size * size).fill(1),
  });

  it("is each of the two at its end", () => {
    const a = square(10, 10, 6);
    const b = square(8, 8, 12);
    const [first, last] = shapesBetween(a, b, [0, 1]);
    expect(area(first)).toBe(36);
    expect(area(last)).toBe(144);
    expect(has(first, 10, 10) && !has(first, 9, 10)).toBe(true);
  });

  it("grows evenly from the small one to the large one", () => {
    const [quarter, half, three] = shapesBetween(square(10, 10, 4), square(4, 4, 16), [0.25, 0.5, 0.75]);
    expect(area(quarter)).toBeGreaterThan(16);
    expect(area(half)).toBeGreaterThan(area(quarter));
    expect(area(three)).toBeGreaterThan(area(half));
    expect(area(three)).toBeLessThan(256);
    // Halfway between a 4-wide and a 16-wide square about one centre: about 10 wide.
    expect(has(half, 12, 12)).toBe(true);
    expect(has(half, 5, 12)).toBe(false);
  });

  it("drifts with a shape that moved", () => {
    // x 4..11 and x 8..15: they overlap, as an object does from one slice to the next.
    const [half] = shapesBetween(square(4, 10, 8), square(8, 10, 8), [0.5]);
    // Midway the shape sits between the two, not on either.
    expect(has(half, 10, 13)).toBe(true);
    expect(has(half, 4, 13)).toBe(false);
    expect(has(half, 15, 13)).toBe(false);
  });

  it("fades rather than slides between two shapes that do not overlap", () => {
    const [half] = shapesBetween(square(4, 10, 4), square(20, 10, 4), [0.5]);
    expect(half).toBeNull();
  });
});

describe("filling between the slices an object is drawn on", () => {
  it("plans every slice in a gap and none where there is no gap", () => {
    const editor = new MaskEditor(grid);
    disc(editor, 1, [20.5, 20.5], 3);
    disc(editor, 2, [20.5, 20.5], 3);
    disc(editor, 6, [20.5, 20.5], 7);
    const plan = planInterpolation(editor, slice(1), Z, 1);
    expect(plan.drawn).toBe(3);
    expect(plan.slices.map((entry) => entry.z)).toEqual([3, 4, 5]);
    const areas = plan.slices.map((entry) => area(entry.shape));
    expect(areas[0]).toBeGreaterThan(area(objectOnPlane(editor, slice(2), 1)));
    expect(areas[1]).toBeGreaterThan(areas[0]);
    expect(areas[2]).toBeGreaterThan(areas[1]);
    expect(areas[2]).toBeLessThan(area(objectOnPlane(editor, slice(6), 1)));
  });

  it("written, the object is on every slice from the first to the last, in one undo step", () => {
    const editor = new MaskEditor(grid);
    disc(editor, 1, [20.5, 20.5], 4);
    disc(editor, 10, [24.5, 20.5], 4);
    const plan = planInterpolation(editor, slice(1), Z, 1);
    editor.begin("Fill between");
    for (const { z, shape } of plan.slices) writeBitmap(editor, planeAtDepth(slice(1), Z, z), shape, 1, true);
    editor.end();
    expect(slicesWithObject(editor, slice(1), Z, 1)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    editor.undo();
    expect(slicesWithObject(editor, slice(1), Z, 1)).toEqual([1, 10]);
  });

  it("has nothing to do for an object on one slice", () => {
    const editor = new MaskEditor(grid);
    disc(editor, 4, [20.5, 20.5], 4);
    expect(planInterpolation(editor, slice(4), Z, 1)).toMatchObject({ slices: [], drawn: 1, skipped: 0 });
  });
});

describe("the brush and the fill through the slices", () => {
  it("paints a ball: round in the world, so thick slices take fewer of them", () => {
    const paint = (slicesPerVoxel: number) => {
      const editor = new MaskEditor(grid);
      editor.begin("Paint");
      strokeSegment(editor, slice(6), [20.5, 20.5], [20.5, 20.5], "paint", {
        radius: 4,
        activeId: 1,
        protectOthers: false,
        depth: { axis: Z, slicesPerVoxel },
      });
      editor.end();
      return editor;
    };
    const isotropic = paint(1);
    expect(slicesWithObject(isotropic, slice(6), Z, 1)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10]);
    // The cross-section shrinks away from the middle slice.
    expect(area(objectOnPlane(isotropic, slice(9), 1))).toBeLessThan(area(objectOnPlane(isotropic, slice(6), 1)));
    // Slices four times as far apart as the pixels: the same ball spans one either side.
    expect(slicesWithObject(paint(0.25), slice(6), Z, 1)).toEqual([5, 6, 7]);
    // And without depth it is the disc it always was.
    const flat = new MaskEditor(grid);
    disc(flat, 6, [20.5, 20.5], 4);
    expect(slicesWithObject(flat, slice(6), Z, 1)).toEqual([6]);
  });

  it("stops at the first and the last slice of the stack", () => {
    const editor = new MaskEditor(grid);
    editor.begin("Paint");
    strokeSegment(editor, slice(0), [20.5, 20.5], [20.5, 20.5], "paint", {
      radius: 3,
      activeId: 1,
      protectOthers: false,
      depth: { axis: Z, slicesPerVoxel: 1 },
    });
    editor.end();
    expect(slicesWithObject(editor, slice(0), Z, 1)).toEqual([0, 1, 2, 3]);
  });

  it("fills a closed box through the slices it runs on into, and refuses an open one", () => {
    const editor = new MaskEditor(grid);
    // A hollow box: lids on slices 2 and 6, walls on 3..5.
    editor.begin("Paint");
    for (const z of [2, 6]) {
      const access = editor.plane(slice(z));
      for (let y = 10; y <= 20; y++) for (let x = 10; x <= 20; x++) access.write(x, y, 1);
    }
    for (const z of [3, 4, 5]) {
      const access = editor.plane(slice(z));
      for (let k = 10; k <= 20; k++) {
        access.write(k, 10, 1);
        access.write(k, 20, 1);
        access.write(10, k, 1);
        access.write(20, k, 1);
      }
    }
    editor.end();
    editor.begin("Fill");
    const inside = fillVolumeAt(editor, slice(4), Z, [15.5, 15.5], 2);
    editor.end();
    expect(inside).toMatchObject({ filled: 9 * 9 * 3, truncated: false });
    expect(slicesWithObject(editor, slice(4), Z, 2)).toEqual([3, 4, 5]);

    // A hole in a wall: the fill runs out into the background and is taken back.
    const open = new MaskEditor(grid);
    open.begin("Paint");
    const wall = open.plane(slice(4));
    for (let k = 10; k <= 20; k++) {
      wall.write(k, 10, 1);
      wall.write(10, k, 1);
    }
    open.end();
    open.begin("Fill");
    const outside = fillVolumeAt(open, slice(4), Z, [15.5, 15.5], 2, 500);
    open.cancel();
    expect(outside.truncated).toBe(true);
    expect(slicesWithObject(open, slice(4), Z, 2)).toEqual([]);
  });
});

describe("the draft as outlines", () => {
  const alphaAt = (rgba: Uint8Array, width: number, i: number, j: number) => rgba[(j * width + i) * 4 + 3];

  it("keeps an object's edge and only a trace of its inside", () => {
    // A 6 x 6 tile holding a 4 x 4 object in its middle.
    const read = (i: number, j: number) => (i >= 1 && i <= 4 && j >= 1 && j <= 4 ? 3 : 0);
    const rgba = colorizePlane(read, 6, 6, 1, undefined, { unknown: -1 });
    expect(alphaAt(rgba, 6, 1, 1)).toBe(255);
    expect(alphaAt(rgba, 6, 4, 2)).toBe(255);
    expect(alphaAt(rgba, 6, 2, 2)).toBe(Math.round(255 * OUTLINE_INTERIOR));
    expect(alphaAt(rgba, 6, 0, 0)).toBe(0);
  });

  it("asks past the tile's side, and takes what is not loaded for no edge", () => {
    // The object fills the tile; beyond it: more of it to the right, unknown below, background elsewhere.
    const read = (i: number, j: number) => (i >= 0 && i < 4 && j >= 0 && j < 4 ? 3 : i >= 4 ? 3 : j >= 4 ? -1 : 0);
    const rgba = colorizePlane(read, 4, 4, 1, undefined, { unknown: -1 });
    const inside = Math.round(255 * OUTLINE_INTERIOR);
    expect(alphaAt(rgba, 4, 3, 2)).toBe(inside); // the object goes on to the right
    expect(alphaAt(rgba, 4, 2, 3)).toBe(inside); // not loaded below: not an edge
    expect(alphaAt(rgba, 4, 0, 2)).toBe(255); // background to the left
    expect(alphaAt(rgba, 4, 2, 0)).toBe(255); // background above
  });
});
