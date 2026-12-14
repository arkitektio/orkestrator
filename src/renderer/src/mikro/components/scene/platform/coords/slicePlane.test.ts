import * as THREE from "three";
import { describe, expect, it } from "vitest";
import {
  boxPlanePolygon,
  boxTouchesPlane,
  cutVoxelAt,
  isObliqueToSlice,
  polygonBounds,
  polygonTriangles,
  sliceAxesOf,
  slicePlaneOf,
  sliceStepOf,
  worldZRangeOfBox,
  type Vec3,
} from "./slicePlane";

/** Row-major 4×4 → Matrix4 (three's `set` takes row-major). */
const matrix = (rows: number[][]): THREE.Matrix4 =>
  new THREE.Matrix4().set(...(rows.flat() as Parameters<THREE.Matrix4["set"]>));

/** An axial stack: x, y at 0.5, slices `spacing` apart along world z. */
const axial = (spacing = 2) =>
  matrix([
    [0.5, 0, 0, 0],
    [0, 0.5, 0, 0],
    [0, 0, spacing, 10],
    [0, 0, 0, 1],
  ]);

/**
 * A sagittal stack in an axial scene: lattice x → world y, lattice y → world z,
 * the slices (lattice z) → world x — the stack faces sideways.
 */
const sagittal = () =>
  matrix([
    [0, 0, 5, 0],
    [1, 0, 0, 0],
    [0, 1, 0, 0],
    [0, 0, 0, 1],
  ]);

const box = (x: number, y: number, z: number) => ({ min: [0, 0, 0], max: [x, y, z] });

const sideOf = (p: Vec3, plane: { normal: Vec3; offset: number }) =>
  plane.normal[0] * p[0] + plane.normal[1] * p[1] + plane.normal[2] * p[2] - plane.offset;

describe("isObliqueToSlice", () => {
  it("keeps a stack parallel to the plane on its slices", () => {
    expect(isObliqueToSlice(axial(), box(512, 512, 30))).toBe(false);
  });

  it("keeps a tilt that drifts less than half a slice across the layer", () => {
    // 512 voxels × 0.001 = 0.512 world z of drift against a 2-unit slice step.
    const tilted = matrix([
      [0.5, 0, 0, 0],
      [0, 0.5, 0, 0],
      [0.001, 0, 2, 0],
      [0, 0, 0, 1],
    ]);
    expect(isObliqueToSlice(tilted, box(512, 512, 30))).toBe(false);
  });

  it("cuts a tilt that drifts half a slice or more", () => {
    const tilted = matrix([
      [0.5, 0, 0, 0],
      [0, 0.5, 0, 0],
      [0.002, 0, 2, 0],
      [0, 0, 0, 1],
    ]);
    expect(isObliqueToSlice(tilted, box(512, 512, 30))).toBe(true);
  });

  it("cuts a stack whose slices do not cross world z at all", () => {
    expect(isObliqueToSlice(sagittal(), box(512, 512, 30))).toBe(true);
  });

  it("cuts a stack rotated about x", () => {
    const angle = Math.PI / 6;
    const rotated = new THREE.Matrix4().makeRotationX(angle).multiply(axial());
    expect(isObliqueToSlice(rotated, box(512, 512, 30))).toBe(true);
  });
});

describe("slicePlaneOf", () => {
  it("is the lattice plane whose world z is the slider's", () => {
    const affine = axial(2);
    const plane = slicePlaneOf(affine, 30);
    // world z = 2·lz + 10 = 30 → lz = 10
    expect(sideOf([7, 9, 10], plane)).toBeCloseTo(0);
    const p = new THREE.Vector3(123, 45, 10).applyMatrix4(affine);
    expect(p.z).toBeCloseTo(30);
  });

  it("on a sagittal stack, is a plane of constant lattice y", () => {
    const plane = slicePlaneOf(sagittal(), 200);
    expect(sideOf([0, 200, 0], plane)).toBeCloseTo(0);
    expect(sideOf([511, 200, 29], plane)).toBeCloseTo(0);
    expect(sideOf([0, 201, 0], plane)).not.toBeCloseTo(0);
  });
});

describe("worldZRangeOfBox and sliceStepOf", () => {
  it("spans the box corner to corner", () => {
    expect(worldZRangeOfBox(axial(2), box(512, 512, 30))).toEqual([10, 70]);
    expect(worldZRangeOfBox(sagittal(), box(512, 512, 30))).toEqual([0, 512]);
  });

  it("steps by the axis most aligned with world z", () => {
    expect(sliceStepOf(axial(2))).toBe(2);
    expect(sliceStepOf(sagittal())).toBe(1);
  });
});

describe("boxPlanePolygon", () => {
  it("cuts an axis-aligned box into its cross-section rectangle", () => {
    const polygon = boxPlanePolygon(box(4, 6, 8), { normal: [0, 0, 1], offset: 3 });
    expect(polygon).toHaveLength(4);
    expect(polygon.every((p) => p[2] === 3)).toBe(true);
    expect(polygonBounds(polygon)).toEqual({ min: [0, 0, 3], max: [4, 6, 3] });
  });

  it("cuts a cube through its centre along the diagonal into a hexagon, wound in order", () => {
    const plane = { normal: [1, 1, 1] as Vec3, offset: 3 };
    const polygon = boxPlanePolygon(box(2, 2, 2), plane);
    expect(polygon).toHaveLength(6);
    for (const p of polygon) expect(sideOf(p, plane)).toBeCloseTo(0);
    // Winding: consecutive edges turn the same way around the normal.
    const n = new THREE.Vector3(1, 1, 1);
    const signs = polygon.map((p, i) => {
      const q = polygon[(i + 1) % polygon.length];
      const r = polygon[(i + 2) % polygon.length];
      const e1 = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
      const e2 = new THREE.Vector3(r[0] - q[0], r[1] - q[1], r[2] - q[2]);
      return Math.sign(e1.cross(e2).dot(n));
    });
    expect(new Set(signs).size).toBe(1);
  });

  it("is empty when the plane misses the box, or only touches an edge", () => {
    expect(boxPlanePolygon(box(4, 4, 4), { normal: [0, 0, 1], offset: 9 })).toEqual([]);
    expect(boxPlanePolygon(box(4, 4, 4), { normal: [1, 1, 0], offset: 0 })).toEqual([]);
  });

  it("keeps a face the plane lies on", () => {
    expect(boxPlanePolygon(box(4, 4, 4), { normal: [0, 0, 1], offset: 0 })).toHaveLength(4);
  });

  it("is empty for a degenerate normal or a NaN offset", () => {
    expect(boxPlanePolygon(box(4, 4, 4), { normal: [0, 0, 0], offset: 1 })).toEqual([]);
    expect(boxPlanePolygon(box(4, 4, 4), { normal: [0, 0, 1], offset: Number.NaN })).toEqual([]);
  });
});

describe("polygonTriangles", () => {
  it("fans a polygon into triangles", () => {
    const quad: Vec3[] = [
      [0, 0, 0],
      [1, 0, 0],
      [1, 1, 0],
      [0, 1, 0],
    ];
    expect(Array.from(polygonTriangles(quad))).toEqual([
      0, 0, 0, 1, 0, 0, 1, 1, 0,
      0, 0, 0, 1, 1, 0, 0, 1, 0,
    ]);
    expect(polygonTriangles([])).toHaveLength(0);
  });
});

describe("boxTouchesPlane", () => {
  it("tells a box the plane passes through from one it misses, with slack", () => {
    const plane = { normal: [1, 0, 0] as Vec3, offset: 10 };
    expect(boxTouchesPlane({ min: [8, 0, 0], max: [12, 4, 4] }, plane)).toBe(true);
    expect(boxTouchesPlane({ min: [11, 0, 0], max: [14, 4, 4] }, plane)).toBe(false);
    expect(boxTouchesPlane({ min: [10.4, 0, 0], max: [14, 4, 4] }, plane, 0.5)).toBe(true);
  });
});

describe("cutVoxelAt", () => {
  it("is the cell holding the point on every axis", () => {
    expect(cutVoxelAt([3.7, 0.2, 9.99], [10, 10, 10])).toEqual([3, 0, 9]);
  });

  it("clamps a hit on the far faces into the last cell", () => {
    expect(cutVoxelAt([10, 10, 10], [10, 10, 10])).toEqual([9, 9, 9]);
  });

  it("is null outside the layer", () => {
    expect(cutVoxelAt([-1, 5, 5], [10, 10, 10])).toBeNull();
    expect(cutVoxelAt([5, 5, 10.5], [10, 10, 10])).toBeNull();
  });
});

describe("sliceAxesOf", () => {
  it("pulls the screen's x and y into the lattice, one unit long, lying in the plane", () => {
    const affine = sagittal();
    const [u, v] = sliceAxesOf(affine);
    // world x is the slice axis (lattice z), world y is lattice x.
    expect(u[2]).toBeCloseTo(1);
    expect(v[0]).toBeCloseTo(1);
    for (const d of [u, v]) {
      expect(Math.hypot(...d)).toBeCloseTo(1);
      // Moving along it keeps world z: it lies in the plane.
      const p = new THREE.Vector3(...d).transformDirection(affine);
      expect(p.z).toBeCloseTo(0);
    }
  });
});
