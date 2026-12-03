import * as THREE from "three";
import { describe, expect, it } from "vitest";

import { maskGridForLayer, planeAtWorld, planeFrame, planeOnSlice, type LayerGridSource } from "./planeMapping";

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
