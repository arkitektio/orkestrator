import * as THREE from "three";
import { describe, expect, it } from "vitest";

import {
  maskGridForLayer,
  planeAtWorld,
  planeFrame,
  planeOnSlice,
  planeQuadMatrix,
  planesThroughWorld,
  type LayerGridSource,
} from "./planeMapping";

/** A (t, c, z, y, x) image layer, as much of `LayerState` as the mapping reads. */
const imageLayer = (affineMatrix: number[][] | null = null) =>
  ({
    xAxis: "x",
    yAxis: "y",
    zAxis: "z",
    affineMatrix,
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
        name: "cells",
        axisNames: ["t", "c", "z", "y", "x"],
        dataArrays: [
          { level: 1, shape: [3, 2, 10, 32, 32], chunkShape: [1, 1, 1, 64, 64] },
          { level: 0, shape: [3, 2, 10, 64, 64], chunkShape: [1, 1, 1, 64, 64] },
        ],
      },
    },
  }) as unknown as LayerGridSource & { affineMatrix: number[][] | null };

describe("maskGridForLayer", () => {
  it("takes the image's grid minus its channel, levels in order", () => {
    const result = maskGridForLayer(imageLayer());
    if ("refusal" in result) throw new Error(result.refusal);
    expect(result.imageDatasetId).toBe("img");
    expect(result.grid.axes.map((axis) => axis.name)).toEqual(["t", "z", "y", "x"]);
    expect(result.grid.levels.map((level) => level.shape)).toEqual([
      [3, 10, 64, 64],
      [3, 10, 32, 32],
    ]);
  });

  it("says why an image cannot hold a mask", () => {
    const flat = imageLayer();
    (flat as { yAxis: string | null }).yAxis = null;
    expect(maskGridForLayer(flat)).toHaveProperty("refusal");
  });
});

describe("planeFrame / planeAtWorld", () => {
  const grid = (() => {
    const result = maskGridForLayer(imageLayer());
    if ("refusal" in result) throw new Error(result.refusal);
    return result.grid;
  })();

  it("a world point → the slice holding it, with t from the scene's selection", () => {
    const frame = planeFrame(imageLayer(), grid, { t: 2, c: 1 })!;
    expect(frame).toMatchObject({ xAxis: 3, yAxis: 2, zAxis: 1 });
    const at = planeAtWorld(frame, new THREE.Vector3(12.25, 40.5, 99), 4.5)!;
    expect(at.point[0]).toBeCloseTo(12.25);
    expect(at.point[1]).toBeCloseTo(40.5);
    // The slice comes from the slider's z, not the pointer's (the planner's rule).
    expect(at.plane.fixed).toEqual([2, 4, 0, 0]);
  });

  it("goes back through the layer's placement, and refuses a point past the stack", () => {
    // 0.5 µm pixels, 2 µm slices, offset by (100, 200, 10).
    const affine = [
      [0.5, 0, 0, 100],
      [0, 0.5, 0, 200],
      [0, 0, 2, 10],
      [0, 0, 0, 1],
    ];
    const frame = planeFrame(imageLayer(affine), grid, {})!;
    const at = planeAtWorld(frame, new THREE.Vector3(105, 201, 17), 17)!;
    expect(at.point[0]).toBeCloseTo(10);
    expect(at.point[1]).toBeCloseTo(2);
    expect(at.plane.fixed[1]).toBe(3);
    expect(planeAtWorld(frame, new THREE.Vector3(105, 201, 40), 40)).toBeNull();
    expect(planeOnSlice(frame, 9.9)).toBeNull();
  });
});

describe("planes other than the one the view draws", () => {
  const grid = (() => {
    const result = maskGridForLayer(imageLayer());
    if ("refusal" in result) throw new Error(result.refusal);
    return result.grid;
  })();
  // Voxels of 2 x 3 x 5 world units, moved by (100, 200, 300).
  const frame = planeFrame(
    imageLayer([
      [2, 0, 0, 100],
      [0, 3, 0, 200],
      [0, 0, 5, 300],
      [0, 0, 0, 1],
    ]),
    grid,
    { t: 1 },
  )!;
  const names = grid.axes.map((axis) => axis.name);
  const T = names.indexOf("t");
  const Z = names.indexOf("z");
  const Y = names.indexOf("y");
  const X = names.indexOf("x");
  const corner = (matrix: THREE.Matrix4, x: number, y: number) =>
    new THREE.Vector3(x, y, 0).applyMatrix4(frame.latticeToWorld.clone().multiply(matrix)).toArray();

  it("places the view's own plane as before: a translation and a scale on its slice", () => {
    const fixed = [...frame.fixed];
    fixed[Z] = 4;
    const matrix = planeQuadMatrix(frame, { xAxis: X, yAxis: Y, fixed }, 8, 16, 10, 20)!;
    // The quad's corners are the voxel rectangle's, at the slice's middle (z 4.5).
    expect(corner(matrix, -0.5, -0.5)).toEqual([100 + 8 * 2, 200 + 16 * 3, 300 + 4.5 * 5]);
    expect(corner(matrix, 0.5, 0.5)).toEqual([100 + 18 * 2, 200 + 36 * 3, 300 + 4.5 * 5]);
  });

  it("stands an XZ plane up in the volume: its sides run along x and z, at its y", () => {
    const fixed = [...frame.fixed];
    fixed[Y] = 7;
    const matrix = planeQuadMatrix(frame, { xAxis: X, yAxis: Z, fixed }, 0, 2, 10, 4)!;
    expect(corner(matrix, -0.5, -0.5)).toEqual([100, 200 + 7.5 * 3, 300 + 2 * 5]);
    expect(corner(matrix, 0.5, 0.5)).toEqual([100 + 10 * 2, 200 + 7.5 * 3, 300 + 6 * 5]);
  });

  it("refuses a plane along an axis the frame does not draw", () => {
    expect(planeQuadMatrix(frame, { xAxis: X, yAxis: T, fixed: frame.fixed }, 0, 0, 1, 1)).toBeNull();
  });

  it("finds the three planes through a world point, each holding one axis at its voxel", () => {
    // World (121, 222, 321) is lattice (10.5, 7.33, 4.2).
    const planes = planesThroughWorld(frame, [121, 222, 321]);
    expect(planes.map((plane) => [plane.xAxis, plane.yAxis])).toEqual([
      [Y, Z],
      [X, Z],
      [X, Y],
    ]);
    expect(planes[0].fixed[X]).toBe(10);
    expect(planes[1].fixed[Y]).toBe(7);
    expect(planes[2].fixed[Z]).toBe(4);
    // The time point is the frame's on every one of them.
    expect(planes.every((plane) => plane.fixed[T] === 1)).toBe(true);
  });

  it("leaves out a plane whose voxel is outside the grid", () => {
    // z 300 + 50 * 5 is past the ten slices; x and y are inside.
    expect(planesThroughWorld(frame, [121, 222, 550]).map((plane) => [plane.xAxis, plane.yAxis])).toEqual([
      [Y, Z],
      [X, Z],
    ]);
  });
});
