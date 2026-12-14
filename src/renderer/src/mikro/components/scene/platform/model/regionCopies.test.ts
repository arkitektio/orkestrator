import { describe, expect, it } from "vitest";
import { clipToRegion, expandRegionCopies, followParent, regionParentOf } from "./regionCopies";

const PLANE_A = { matrix: [[0, 0, 120], [1, 0, 0], [0, 1, 0]], inputAxes: ["y", "x"], outputAxes: ["z", "y", "x"], total: true };
const PLANE_B = { ...PLANE_A, matrix: [[0, 0, 200], [1, 0, 0], [0, 1, 0]] };

const slide = {
  id: "7",
  asAffine: null,
  lens: { axisNames: ["c", "y", "x"], slices: [{ axis: "c", start: 1, stop: 2 }], dataset: { intrinsicSystem: { id: "grid" } } },
  regionPlacements: [
    { region: { annotation: "11" }, asAffine: PLANE_A, boxMin: [0, 0], boxMax: [30.4, 30], boxSystem: "grid" },
    { region: { annotation: "12" }, asAffine: PLANE_B, boxMin: [34, 34], boxMax: [60, 60], boxSystem: "grid" },
    // A box in another frame cannot clip this lens: not drawn rather than drawn whole.
    { region: { annotation: "13" }, asAffine: PLANE_B, boxMin: [0, 0], boxMax: [1, 1], boxSystem: "elsewhere" },
  ],
};

describe("expandRegionCopies", () => {
  it("draws a slide once per region, on that region's plane, clipped to its box", () => {
    const copies = expandRegionCopies([slide]);
    expect(copies.map((c) => c.id)).toEqual(["7#region:a11", "7#region:a12"]);
    expect(copies.map((c) => regionParentOf(c.id))).toEqual(["7", "7"]);
    expect(copies[1].asAffine).toMatchObject({ matrix: PLANE_B.matrix, fields: [] });
    expect(copies[0].lens.slices).toEqual([
      { axis: "c", start: 1, stop: 2 },
      { axis: "y", start: 0, stop: 31 },
      { axis: "x", start: 0, stop: 30 },
    ]);
  });

  it("leaves a layer with one placement alone", () => {
    expect(expandRegionCopies([{ ...slide, asAffine: PLANE_A }])).toEqual([]);
    expect(regionParentOf("7")).toBeNull();
  });

  it("draws nothing where an existing slice misses the box", () => {
    const lens = { ...slide.lens, slices: [{ axis: "x", start: 5, stop: 10 }] };
    expect(clipToRegion(lens, slide.regionPlacements[1])).toEqual([
      { axis: "x", start: 34, stop: 34 },
      { axis: "y", start: 34, stop: 60 },
    ]);
  });
});

describe("followParent", () => {
  it("takes the parent's settings and keeps the copy's placement", () => {
    const parent = { id: "7", opacity: 0.3, affineMatrix: null, lens: "parent", renderAxes: { x: "x" } };
    const copy = { id: "7#region:a11", opacity: 1, affineMatrix: [[1]], lens: "copy", renderAxes: { x: "x" } };
    expect(followParent(parent, copy)).toEqual({ ...copy, opacity: 0.3 });
  });
});
