import { describe, expect, it } from "vitest";

import { chunkKey } from "../grid/chunks";
import { maskGridFromImage } from "../grid/maskGrid";
import { strokeSegment } from "../tools/apply";
import { BaseMask } from "./baseMask";
import { MaskEditor, type MaskPlane } from "./maskEditor";
import { planWandWindow } from "./wandImage";
import type { PlaneFrame } from "./planeMapping";

/**
 * One session, several planes: the quad's slice panels each draw and paint
 * their own plane of the same voxels (`shell/quad`).
 */

// (z, y, x) 300³ in 256³ chunks: a chunk holds 2 x 2 x 2 draft tiles.
const grid = maskGridFromImage({
  axes: [
    { name: "z", type: "SPACE" },
    { name: "y", type: "SPACE" },
    { name: "x", type: "SPACE" },
  ],
  levelShapes: [[300, 300, 300]],
  chunks: [256, 256, 256],
});
const Z = 0;
const Y = 1;
const X = 2;
const xy = (z: number): MaskPlane => ({ xAxis: X, yAxis: Y, fixed: [z, 0, 0] });
const xz = (y: number): MaskPlane => ({ xAxis: X, yAxis: Z, fixed: [0, y, 0] });
const yz = (x: number): MaskPlane => ({ xAxis: Y, yAxis: Z, fixed: [0, 0, x] });
const dot = { radius: 0.5, activeId: 1, protectOthers: false };
const first = chunkKey([0, 0, 0]);

describe("draft tile versions across planes", () => {
  it("a stroke on an XY slice moves the tiles the other planes draw through it", () => {
    const editor = new MaskEditor(grid);
    // Voxel (z 200, y 10, x 150): the second tile along z and x, the first along y.
    const through = { xz: [first, xz(10), 1, 1], yz: [first, yz(150), 0, 1] } as const;
    const before = { xz: editor.versionOf(...through.xz), yz: editor.versionOf(...through.yz) };
    editor.begin("Paint");
    strokeSegment(editor, xy(200), [150.5, 10.5], [150.5, 10.5], "paint", dot);
    editor.end();
    expect(editor.versionOf(first, xy(200), 1, 0)).toBeGreaterThan(0);
    expect(editor.versionOf(...through.xz)).toBeGreaterThan(before.xz);
    expect(editor.versionOf(...through.yz)).toBeGreaterThan(before.yz);
  });

  it("leaves the tiles of slices it did not touch alone", () => {
    const editor = new MaskEditor(grid);
    editor.begin("Paint");
    strokeSegment(editor, xy(200), [150.5, 10.5], [150.5, 10.5], "paint", dot);
    editor.end();
    // The same XY tile numbers on a slice in the chunk's other z block.
    expect(editor.versionOf(first, xy(5), 1, 0)).toBe(0);
    // An XZ plane through the chunk's other y block, and the tile beside the one painted.
    expect(editor.versionOf(first, xz(200), 1, 1)).toBe(0);
    expect(editor.versionOf(first, xz(10), 0, 1)).toBe(0);
  });

  it("painted from an XZ plane, the voxel reads from the XY slice through it", () => {
    const editor = new MaskEditor(grid);
    editor.begin("Paint");
    strokeSegment(editor, xz(10), [150.5, 200.5], [150.5, 200.5], "paint", dot);
    editor.end();
    expect(editor.plane(xy(200)).read(150, 10)).toBe(1);
    expect(editor.plane(yz(150)).read(10, 200)).toBe(1);
    expect(editor.versionOf(first, xy(200), 1, 0)).toBeGreaterThan(0);
  });
});

describe("the base mask, wanted by several views", () => {
  const source = {
    datasetId: "d",
    store: { id: "s", key: "k" },
    axisNames: ["z", "y", "x"],
    shape: [300, 300, 300],
  };
  // No reader: what is asked for stays queued, which is what is counted here.
  const baseMask = () => new BaseMask(grid, source, () => null, () => {}, () => {});
  const a = chunkKey([0, 0, 0]);
  const b = chunkKey([0, 0, 1]);
  const c = chunkKey([1, 0, 0]);

  it("one view moving on does not drop what another still waits for", () => {
    const base = baseMask();
    base.want("xy", [a, b]);
    base.want("xz", [a, c]);
    expect(base.pending).toBe(3);
    base.want("xy", []);
    expect(base.pending).toBe(2);
    base.release("xz");
    expect(base.pending).toBe(0);
  });

  it("is over budget while any view is, and a view's next ask clears its own", () => {
    const base = baseMask();
    base.want("xy", [a]);
    base.overBudget("xz");
    expect(base.anyOverBudget).toBe(true);
    // The view past its budget asks for nothing new; the other's chunk stays queued.
    expect(base.pending).toBe(1);
    base.want("xz", [c]);
    expect(base.anyOverBudget).toBe(false);
    base.overBudget("xy");
    base.release("xy");
    expect(base.anyOverBudget).toBe(false);
  });
});

describe("the wand's window on different planes", () => {
  const layerOn = (xAxis: string, yAxis: string, zAxis: string) => ({
    xAxis,
    yAxis,
    zAxis,
    intensityAxis: null,
    channels: [],
    lens: {
      slices: [],
      dataset: {
        axisNames: ["z", "y", "x"],
        dataArrays: [{ level: 0, shape: [300, 300, 300], store: { id: "s", key: "k" } }],
      },
    },
  });
  const plan = (layer: ReturnType<typeof layerOn>, plane: MaskPlane) =>
    planWandWindow({
      layer: layer as unknown as Parameters<typeof planWandWindow>[0]["layer"],
      frame: { grid } as PlaneFrame,
      plane,
      seed: [0, 0],
      voxelsPerPixel: 1,
      dimSelections: {},
    });

  it("an XY plane at z = 0 and an XZ plane at y = 0 are not the same plane", () => {
    const flat = plan(layerOn("x", "y", "z"), xy(0));
    const side = plan(layerOn("x", "z", "y"), xz(0));
    expect(flat).not.toBeNull();
    expect(side).not.toBeNull();
    expect(flat!.planeKey).not.toBe(side!.planeKey);
    expect(flat!.key).not.toBe(side!.key);
  });
});
