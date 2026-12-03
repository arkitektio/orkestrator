import { describe, expect, it } from "vitest";

import { maskGridForLayer, planeFrame, type LayerGridSource } from "../session/planeMapping";
import { MaskEditor, type MaskPlane } from "../session/maskEditor";
import { planWandWindow, wandCellOf, type WandImage } from "../session/wandImage";
import { strokeSegment } from "./apply";
import { brushPreview, floodPreview, wandPreview } from "./preview";
import { growWandRegion, prepareWandField, wandWrite, type WandOptions } from "./wand";

const SIZE = 40;

/** A bright ring (a cell's membrane) around a mid-grey interior, on a dark field. */
const cellImage = (): Float32Array => {
  const values = new Float32Array(SIZE * SIZE);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const r = Math.hypot(x - 20, y - 20);
      values[y * SIZE + x] = r < 8 ? 100 : r < 10 ? 200 : 10;
    }
  }
  return values;
};

const options = (patch: Partial<WandOptions> = {}): WandOptions => ({
  metric: "similar",
  tolerance: 0.1,
  edges: 0,
  fillHoles: false,
  ...patch,
});

describe("the wand's region", () => {
  it("grows over what is like the seed, and stops where the image changes", () => {
    const field = prepareWandField(cellImage(), SIZE, SIZE, 0);
    const inside = growWandRegion(field, [20, 20], options())!;
    // The interior disc r < 8, no more: the membrane is far brighter.
    let expected = 0;
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) if (Math.hypot(x - 20, y - 20) < 8) expected++;
    expect(inside.count).toBe(expected);
    expect(inside.touchesEdge).toBe(false);
    // Brighter-than from the interior takes the membrane too.
    const bright = growWandRegion(field, [20, 20], options({ metric: "bright" }))!;
    expect(bright.count).toBeGreaterThan(inside.count);
    expect(bright.mask[20 * SIZE + 29]).toBe(1);
    // The background is one connected field touching the window's edge.
    expect(growWandRegion(field, [1, 1], options())!.touchesEdge).toBe(true);
  });

  it("edges stop the region before the intensity term would", () => {
    // A smooth ramp has no edge the intensity term would stop at, but the step does.
    const values = new Float32Array(SIZE * SIZE);
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) values[y * SIZE + x] = x < 20 ? x : x + 5;
    const field = prepareWandField(values, SIZE, SIZE, 0);
    const loose = growWandRegion(field, [5, 5], options({ tolerance: 1 }))!;
    expect(loose.count).toBe(SIZE * SIZE);
    const edged = growWandRegion(field, [5, 5], options({ tolerance: 0.5, edges: 1 }))!;
    expect(edged.mask[5 * SIZE + 30]).toBe(0);
    expect(edged.mask[5 * SIZE + 10]).toBe(1);
  });

  it("fills the holes it surrounds, and never crosses unread voxels", () => {
    const values = cellImage();
    // A dark speck inside the interior: a hole without fillHoles.
    values[20 * SIZE + 20] = 10;
    const field = prepareWandField(values, SIZE, SIZE, 0);
    const holed = growWandRegion(field, [18, 18], options())!;
    expect(holed.mask[20 * SIZE + 20]).toBe(0);
    const filled = growWandRegion(field, [18, 18], options({ fillHoles: true }))!;
    expect(filled.mask[20 * SIZE + 20]).toBe(1);
    expect(filled.count).toBe(holed.count + 1);

    const unread = cellImage();
    for (let y = 0; y < SIZE; y++) unread[y * SIZE + 20] = NaN;
    const split = growWandRegion(prepareWandField(unread, SIZE, SIZE, 0), [15, 20], options())!;
    expect(split.maxX).toBeLessThan(20);
    expect(growWandRegion(prepareWandField(unread, SIZE, SIZE, 0), [20, 5], options())).toBeNull();
  });

  it("writes a coarse region block by block, and its preview covers the same voxels", () => {
    const grid = maskGridForLayerOrThrow();
    const editor = new MaskEditor(grid);
    const plane: MaskPlane = { xAxis: 3, yAxis: 2, fixed: [0, 0, 0, 0] };
    const field = prepareWandField(cellImage(), SIZE, SIZE, 0);
    const region = growWandRegion(field, [20, 20], options())!;
    const placement = { originX: 8, originY: 4, stepX: 2, stepY: 2 };
    editor.begin("Wand");
    wandWrite(editor, plane, region, field, placement, { activeId: 7, protectOthers: true });
    editor.end();
    expect(editor.voxelCounts().get(7)).toBe(region.count * 4);
    const preview = wandPreview(region, field.width, placement, 7);
    expect(preview.originX).toBe(8 + region.minX * 2);
    expect(preview.stepX).toBe(2);
    let shown = 0;
    for (let k = 3; k < preview.rgba.length; k += 4) if (preview.rgba[k] > 0) shown++;
    expect(shown).toBe(region.count);
  });
});

/** (t, c, z, y, x) 2 x 3 x 10 x 128 x 128 with a 2x and a 4x xy level. */
const layer = {
  xAxis: "x",
  yAxis: "y",
  zAxis: "z",
  intensityAxis: "c",
  affineMatrix: null,
  channels: [
    { visible: false, intensityIndex: 0 },
    { visible: true, intensityIndex: 2 },
  ],
  lens: {
    slices: [],
    coordinateSystem: {
      axes: [
        { name: "t", type: "TIME" },
        { name: "c", type: "CHANNEL" },
        { name: "z", type: "SPACE" },
        { name: "y", type: "SPACE" },
        { name: "x", type: "SPACE" },
      ],
    },
    dataset: {
      id: "img",
      axisNames: ["t", "c", "z", "y", "x"],
      dataArrays: [
        { level: 0, shape: [2, 3, 10, 128, 128], chunkShape: [1, 1, 1, 64, 64], store: { id: "s0", key: "k0" } },
        { level: 1, shape: [2, 3, 10, 64, 64], chunkShape: [1, 1, 1, 64, 64], store: { id: "s1", key: "k1" } },
        { level: 2, shape: [2, 3, 10, 32, 32], chunkShape: [1, 1, 1, 32, 32], store: { id: "s2", key: "k2" } },
      ],
    },
  },
} as unknown as LayerGridSource & Parameters<typeof planWandWindow>[0]["layer"] & { affineMatrix: null };

function maskGridForLayerOrThrow() {
  const result = maskGridForLayer(layer);
  if ("refusal" in result) throw new Error(result.refusal);
  return result.grid;
}

describe("the wand's window", () => {
  const grid = maskGridForLayerOrThrow();
  const frame = planeFrame(layer, grid, {})!;
  const plane: MaskPlane = { xAxis: 3, yAxis: 2, fixed: [1, 6, 0, 0] };

  it("reads the coarsest level still finer than a screen pixel, on the plane's z and t and the visible channel", () => {
    const fine = planWandWindow({ layer, frame, plane, seed: [50, 60], voxelsPerPixel: 1, dimSelections: {} })!;
    expect(fine.level).toBe(0);
    expect(fine.ranges.slice(0, 3)).toEqual([
      { start: 1, stop: 2 },
      { start: 2, stop: 3 },
      { start: 6, stop: 7 },
    ]);
    expect(fine.placement).toEqual({ originX: 0, originY: 0, stepX: 1, stepY: 1 });

    const zoomedOut = planWandWindow({ layer, frame, plane, seed: [50, 60], voxelsPerPixel: 3, dimSelections: {} })!;
    expect(zoomedOut.level).toBe(1);
    expect(zoomedOut.store).toEqual({ id: "s1", key: "k1" });
    expect(zoomedOut.width).toBe(64);
    expect(zoomedOut.placement.stepX).toBe(2);
  });

  it("finds the seed's cell, and keeps a window only while the seed is well inside it", () => {
    const plan = planWandWindow({ layer, frame, plane, seed: [50, 60], voxelsPerPixel: 3, dimSelections: {} })!;
    const image: WandImage = { plan, values: new Float32Array(plan.width * plan.height) };
    expect(wandCellOf(image, [50, 61])).toEqual([25, 30]);
    expect(wandCellOf(image, [1, 1], 16)).toBeNull();
  });
});

describe("previews", () => {
  const grid = maskGridForLayerOrThrow();
  const plane: MaskPlane = { xAxis: 3, yAxis: 2, fixed: [0, 0, 0, 0] };

  it("the brush shows what it would change, and what it would spare", () => {
    const editor = new MaskEditor(grid);
    editor.begin("Paint");
    strokeSegment(editor, plane, [10.5, 10.5], [10.5, 10.5], "paint", { radius: 1, activeId: 2, protectOthers: false });
    editor.end();
    const preview = brushPreview(editor, plane, [11.5, 10.5], "paint", { radius: 3, activeId: 5, protectOthers: true })!;
    const alphaAt = (x: number, y: number) => preview.rgba[((y - preview.originY) * preview.width + (x - preview.originX)) * 4 + 3];
    // Object 2 is protected: shown faint. Background next to it: shown strong.
    expect(alphaAt(10, 10)).toBeGreaterThan(0);
    expect(alphaAt(10, 10)).toBeLessThan(alphaAt(13, 10));
    expect(alphaAt(11 + 4, 10)).toBe(0);
  });

  it("a fill previews its region, and says when it is open", () => {
    const editor = new MaskEditor(grid);
    editor.begin("Paint");
    for (const [a, b] of [
      [[2.5, 2.5], [8.5, 2.5]],
      [[8.5, 2.5], [8.5, 8.5]],
      [[8.5, 8.5], [2.5, 8.5]],
      [[2.5, 8.5], [2.5, 2.5]],
    ] as const) {
      strokeSegment(editor, plane, a, b, "paint", { radius: 0.5, activeId: 1, protectOthers: true });
    }
    editor.end();
    const inside = floodPreview(editor, plane, [5.5, 5.5], () => [1, 0, 0]);
    expect(inside.open).toBe(false);
    expect(inside.preview).toMatchObject({ originX: 3, originY: 3, width: 5, height: 5 });
    expect(floodPreview(editor, plane, [20.5, 20.5], () => [1, 0, 0], 100)).toMatchObject({ open: true, preview: null });
    expect(floodPreview(editor, plane, [5.5, 5.5], () => null).preview).toBeNull();
  });
});
