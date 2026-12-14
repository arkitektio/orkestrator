import { describe, expect, it } from "vitest";
import type { LayerState } from "../model/layerModel";
import {
  buildAffineMatrix,
  finestLayerZStep,
  isLayerObliqueToSlice,
  isLayerOutOfPlane,
  latticeZToSlice,
  layerZSpan,
  physicalToVoxelZ,
  sceneHasVolume,
  sceneZExtent,
  sliceToLatticeZ,
  voxelToPhysicalZ,
} from "./worldTransform";

/**
 * A stack whose slice `k` the server places at world z `origin + k * spacing`,
 * with the affine `composeLatticeAffine` gives its layer: corner-anchored, so
 * the lattice is half a cell ahead of the index on every rendered axis.
 */
const stack = (slices: number, spacing: number, origin = 0): LayerState =>
  ({
    zAxis: "z",
    affineMatrix: [
      [0.5, 0, 0, -0.25],
      [0, 0.5, 0, -0.25],
      [0, 0, spacing, origin - spacing / 2],
      [0, 0, 0, 1],
    ],
    lens: { axisNames: ["z", "y", "x"], shape: [slices, 1024, 1024] },
  }) as unknown as LayerState;

describe("a slice is its lattice cell, and sits at the cell's centre", () => {
  it("names the centre of cell [k, k + 1) and the cell a z falls in", () => {
    expect(sliceToLatticeZ(0)).toBe(0.5);
    expect(sliceToLatticeZ(35)).toBe(35.5);
    expect(latticeZToSlice(35.99)).toBe(35);
    expect(latticeZToSlice(36)).toBe(36);
    expect(latticeZToSlice(-0.01)).toBe(-1);
  });

  it("puts slice k at the world z the server puts index k", () => {
    const affine = buildAffineMatrix(stack(36, 2, 10));
    expect(voxelToPhysicalZ(affine, 0)).toBe(10);
    expect(voxelToPhysicalZ(affine, 35)).toBe(80);
  });

  it("scrubs from the first slice's centre to the last one's", () => {
    expect(sceneZExtent([stack(36, 2)])).toEqual({ min: 0, max: 70, step: 2 });
    expect(finestLayerZStep([stack(36, 2), stack(8, 5)])).toBe(2);
  });

  it("reads a world z back as the nearest slice", () => {
    const affine = buildAffineMatrix(stack(36, 2));
    for (const slice of [0, 1, 17, 35]) {
      expect(physicalToVoxelZ(affine, slice * 2, 35)).toBe(slice);
      expect(physicalToVoxelZ(affine, slice * 2 - 0.9, 35)).toBe(slice);
      expect(physicalToVoxelZ(affine, slice * 2 + 0.9, 35)).toBe(slice);
    }
    expect(physicalToVoxelZ(affine, 500, 35)).toBe(35);
    expect(physicalToVoxelZ(affine, -500, 35)).toBe(0);
  });

  it("is in plane up to half a slice past the end slices", () => {
    const layer = stack(36, 2);
    expect(isLayerOutOfPlane(layer, -0.9)).toBe(false);
    expect(isLayerOutOfPlane(layer, -1.1)).toBe(true);
    expect(isLayerOutOfPlane(layer, 70.9)).toBe(false);
    expect(isLayerOutOfPlane(layer, 71.1)).toBe(true);
  });
});

describe("a scene is a volume only with depth on every spatial axis", () => {
  const layer = (axisNames: string[], shape: number[], zAxis: string | null = "z"): LayerState =>
    ({ xAxis: "x", yAxis: "y", zAxis, lens: { axisNames, shape } }) as unknown as LayerState;

  it("offers the quad for a stack", () => {
    expect(sceneHasVolume([layer(["c", "z", "y", "x"], [2, 36, 512, 512])])).toBe(true);
  });

  it("does not for one z slice, no z axis, or no layers", () => {
    expect(sceneHasVolume([layer(["c", "z", "y", "x"], [2, 1, 512, 512])])).toBe(false);
    expect(sceneHasVolume([layer(["c", "y", "x"], [2, 512, 512], null)])).toBe(false);
    expect(sceneHasVolume([])).toBe(false);
  });

  it("finds the flat axis wherever the view put it", () => {
    // Under an XZ view, the plane's single z slice is the layer's y axis.
    const xz = { xAxis: "x", yAxis: "z", zAxis: "y", lens: { axisNames: ["z", "y", "x"], shape: [1, 512, 512] } };
    expect(sceneHasVolume([xz as unknown as LayerState])).toBe(false);
  });

  it("is a volume when any one layer is", () => {
    expect(
      sceneHasVolume([layer(["y", "x"], [512, 512], null), layer(["z", "y", "x"], [8, 64, 64])]),
    ).toBe(true);
  });
});

describe("a stack tilted against the flat view's plane is cut, not sliced", () => {
  /**
   * 30 sagittal slices 5 apart in an axial scene: lattice x → world y, lattice y
   * → world z, the slices (lattice z) → world x.
   */
  const sagittal = {
    xAxis: "x",
    yAxis: "y",
    zAxis: "z",
    affineMatrix: [
      [0, 0, 5, 0],
      [1, 0, 0, 0],
      [0, 1, 0, 0],
      [0, 0, 0, 1],
    ],
    lens: { axisNames: ["z", "y", "x"], shape: [30, 512, 512] },
  } as unknown as LayerState;

  const axial = { ...stack(36, 2), xAxis: "x", yAxis: "y" } as unknown as LayerState;

  it("tells the two apart", () => {
    expect(isLayerObliqueToSlice(sagittal)).toBe(true);
    expect(isLayerObliqueToSlice(axial)).toBe(false);
  });

  it("spans an oblique stack's box corner to corner, in steps of its finest z", () => {
    expect(layerZSpan(sagittal)).toEqual({ min: 0, max: 512, steps: 512, oblique: true });
    expect(layerZSpan(axial)).toEqual({ min: 0, max: 70, steps: 35, oblique: false });
  });

  it("pools both into the slider's extent", () => {
    expect(sceneZExtent([axial, sagittal])).toEqual({ min: 0, max: 512, step: 1 });
    expect(finestLayerZStep([axial, sagittal])).toBe(1);
  });

  it("is in plane anywhere inside its box, and out past it", () => {
    expect(isLayerOutOfPlane(sagittal, 0)).toBe(false);
    expect(isLayerOutOfPlane(sagittal, 300)).toBe(false);
    expect(isLayerOutOfPlane(sagittal, 512.5)).toBe(true);
  });
});
