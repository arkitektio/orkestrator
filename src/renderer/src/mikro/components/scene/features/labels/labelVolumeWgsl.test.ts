// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import {
  fragmentWgsl,
  makeTestPool,
} from "../bricks/gpu/__testing__/wgslHarness";
import { createLabelPlaneNodeMaterial, createLabelVolumeNodeMaterial } from "./labelNodeMaterials";
import type { LabelUniformData } from "./labelUniforms";

/**
 * The label raymarcher's WGSL, device-free (see the bricks harness): the smoke
 * alarm for an invalid shader module, which draws nothing and says little.
 */

const LABEL_DATA: LabelUniformData = {
  seed: 1,
  background: 0,
  opacity: 1,
  saturation: 0.8,
  value: 0.9,
  contour: false,
  contourWidth: 1,
  selectionColor: [1, 1, 0],
  showUnselected: true,
};

describe("label raymarcher WGSL", () => {
  it("builds, with the per-brick residency cache", () => {
    const pool = makeTestPool(1, "uint32");
    const { material } = createLabelVolumeNodeMaterial(
      pool,
      { minValue: 0, maxValue: 65535 },
      LABEL_DATA,
    );
    const wgsl = fragmentWgsl(material);
    expect(wgsl).toContain("fn main");
    expect(wgsl).toContain("lblRcLvl");
    // A crop box shortens the march: the stride floor is the UNCROPPED ray's.
    expect(wgsl).toContain("fullRayLen");
  });

  it("builds the 2D label plane, crop discard included", () => {
    const pool = makeTestPool(1, "uint32");
    const { material } = createLabelPlaneNodeMaterial(
      pool,
      { minValue: 0, maxValue: 65535 },
      LABEL_DATA,
    );
    expect(fragmentWgsl(material)).toContain("lblBaseVoxel");
  });

  // A cut (an oblique mask in the flat view): the lattice position as the voxel,
  // and the contour's neighbours along the cut — uniforms, resting on the
  // lattice's own x and y, which is what a slab steps along.
  it("builds the 2D label plane as a cut, contour steps included", () => {
    const pool = makeTestPool(1, "uint32");
    const range = { minValue: 0, maxValue: 65535 };
    const slab = createLabelPlaneNodeMaterial(pool, range, LABEL_DATA);
    const cut = createLabelPlaneNodeMaterial(pool, range, LABEL_DATA, { oblique: true });
    const cutWgsl = fragmentWgsl(cut.material);
    expect(cutWgsl).toContain("lblBaseVoxel");
    expect(cutWgsl).not.toEqual(fragmentWgsl(slab.material));
    for (const { nodes } of [slab, cut]) {
      expect(nodes.uContourStepU.value.toArray()).toEqual([1, 0, 0]);
      expect(nodes.uContourStepV.value.toArray()).toEqual([0, 1, 0]);
    }
  });

  // `hideBelowMin` is a uniform in BOTH graphs from construction: toggling it
  // must be a uniform write, never a recompile.
  it("carries the hide-the-bottom uniform in both materials, off by default", () => {
    const pool = makeTestPool(1, "uint32");
    const range = { minValue: 0, maxValue: 65535 };
    for (const { nodes } of [
      createLabelPlaneNodeMaterial(pool, range, LABEL_DATA),
      createLabelVolumeNodeMaterial(pool, range, LABEL_DATA),
    ]) {
      expect(nodes.uLutHideBottom.value).toBe(0);
    }
  });
});
