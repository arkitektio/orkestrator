import * as THREE from "three";
import { describe, expect, it } from "vitest";

import { AnnotationKind } from "@/mikro/api/graphql";
import type { VisibleRoi } from "./roiSelectionStore";
import { roiContains, roisAtPoint } from "./roisAtPoint";

const IDENTITY = new THREE.Matrix4();

/** A placed shape: its world box derived from the vectors, as the layer does. */
const shape = (
  id: string,
  kind: AnnotationKind,
  vectors: number[][],
  { layerId = "layer:a", toWorld = IDENTITY as THREE.Matrix4 | undefined } = {},
): VisibleRoi => {
  const xs = vectors.map((v) => v[0]);
  const ys = vectors.map((v) => v[1]);
  const zs = vectors.map((v) => v[2] ?? 0);
  return {
    id,
    layerId,
    name: id,
    kind,
    systemId: null,
    axisNames: [],
    vectors,
    coordinates: [],
    bounds: { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) },
    zSpan: { min: Math.min(...zs), max: Math.max(...zs) },
    toWorld,
  };
};

const at = (x: number, y: number, z: number | null = null) => ({ x, y, z });

const layers = (...rois: VisibleRoi[]) => {
  const out: Record<string, Map<string, VisibleRoi>> = {};
  for (const roi of rois) (out[roi.layerId] ??= new Map()).set(roi.id, roi);
  return out;
};

describe("roiContains", () => {
  // An L: its box holds (8, 8), the shape does not.
  const ell = shape("ell", AnnotationKind.Polygon, [
    [0, 0, 0],
    [10, 0, 0],
    [10, 2, 0],
    [2, 2, 0],
    [2, 10, 0],
    [0, 10, 0],
  ]);

  it("tests a polygon against its outline, not its box", () => {
    expect(roiContains(ell, at(1, 5), 0.1)).toBe(true);
    expect(roiContains(ell, at(8, 8), 0.1)).toBe(false);
  });

  it("takes a point just outside the edge within the tolerance", () => {
    expect(roiContains(ell, at(10.3, 1), 0.5)).toBe(true);
    expect(roiContains(ell, at(10.3, 1), 0.1)).toBe(false);
  });

  it("falls back to the box without a placement", () => {
    expect(roiContains({ ...ell, toWorld: undefined }, at(8, 8), 0.1)).toBe(true);
  });

  it("reads the outline through the layer's matrix", () => {
    const shifted = new THREE.Matrix4().makeTranslation(100, 0, 0);
    const moved = { ...ell, toWorld: shifted, bounds: { minX: 100, maxX: 110, minY: 0, maxY: 10 } };
    expect(roiContains(moved, at(101, 5), 0.1)).toBe(true);
    expect(roiContains(moved, at(1, 5), 0.1)).toBe(false);
  });

  it("hits a path only near its stroke", () => {
    const path = shape("path", AnnotationKind.Path, [
      [0, 0, 0],
      [10, 10, 0],
    ]);
    expect(roiContains(path, at(5, 5.2), 0.5)).toBe(true);
    expect(roiContains(path, at(8, 2), 0.5)).toBe(false);
  });

  it("hits a point within the tolerance", () => {
    const point = shape("point", AnnotationKind.Point, [[3, 3, 0]]);
    expect(roiContains(point, at(3.4, 3), 0.5)).toBe(true);
    expect(roiContains(point, at(4, 3), 0.5)).toBe(false);
  });

  it("reads an ellipse as its ring, not its corners", () => {
    const ellipse = shape("e", AnnotationKind.Ellipse, [
      [0, 0, 0],
      [10, 10, 0],
    ]);
    expect(roiContains(ellipse, at(5, 5), 0.1)).toBe(true);
    expect(roiContains(ellipse, at(0.5, 0.5), 0.1)).toBe(false);
    const circle = { ...ellipse, kind: AnnotationKind.Circle };
    expect(roiContains(circle, at(5, 5), 0.1)).toBe(true);
    expect(roiContains(circle, at(0.5, 0.5), 0.1)).toBe(false);
  });

  it("misses a 3D point outside the shape's z extent, and ignores z in 2D", () => {
    const deep = shape("deep", AnnotationKind.Rectangle, [
      [0, 0, 5],
      [10, 10, 6],
    ]);
    expect(roiContains(deep, at(5, 5, 20), 0.1)).toBe(false);
    expect(roiContains(deep, at(5, 5, 5.5), 0.1)).toBe(true);
    expect(roiContains(deep, at(5, 5, null), 0.1)).toBe(true);
  });
});

describe("roisAtPoint", () => {
  const region = shape("region", AnnotationKind.Rectangle, [
    [0, 0, 0],
    [100, 100, 0],
  ]);
  const cell = shape(
    "cell",
    AnnotationKind.Rectangle,
    [
      [10, 10, 0],
      [50, 50, 0],
    ],
    { layerId: "layer:b" },
  );
  const nucleus = shape("nucleus", AnnotationKind.Ellipse, [
    [20, 20, 0],
    [30, 30, 0],
  ]);
  const elsewhere = shape("elsewhere", AnnotationKind.Rectangle, [
    [200, 200, 0],
    [300, 300, 0],
  ]);

  it("lists every shape at the point across layers, the most specific first", () => {
    const hits = roisAtPoint(layers(region, cell, nucleus, elsewhere), at(25, 25), 0.5);
    expect(hits.map((roi) => roi.id)).toEqual(["nucleus", "cell", "region"]);
  });

  it("puts the hovered shape first", () => {
    const hits = roisAtPoint(layers(region, cell, nucleus), at(25, 25), 0.5, "region");
    expect(hits.map((roi) => roi.id)).toEqual(["region", "nucleus", "cell"]);
  });

  it("is empty where nothing is", () => {
    expect(roisAtPoint(layers(region, cell), at(150, 150), 0.5)).toEqual([]);
  });
});
