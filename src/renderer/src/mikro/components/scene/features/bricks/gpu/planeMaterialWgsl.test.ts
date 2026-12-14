// @vitest-environment jsdom
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { Blending, ColorMap, ProjectionMode } from "@/mikro/api/graphql";
import type { LayerState } from "../../../platform/model/layerModel";
import { buildChannelUniformData } from "./channelUniforms";
import { buildIntensityUniformData } from "./intensityUniforms";
import { buildRgbUniformData } from "./rgbUniforms";
import { createPlaneNodeMaterial } from "./brickNodeMaterials";
import { createIntensityPlaneMaterial, createRgbPlaneMaterial } from "./intensityNodeMaterials";
import { fragmentWgsl, makeTestPool } from "./__testing__/wgslHarness";

/**
 * The 2D plane compositors' WGSL, device-free (see the harness). All three
 * carry the crop box's fragment discard, and an invalid shader module here is
 * total: every flat image layer goes blank, crop or no crop.
 */

const channel = (index: number) => ({
  type: "channel",
  kind: "channel",
  label: null,
  intensityAxis: "c",
  intensityIndex: index,
  visible: true,
  transfer: {
    colormap: ColorMap.Viridis,
    color: null,
    climMin: 0,
    climMax: 255,
    gamma: 1,
    opacity: 1,
    invert: false,
  },
});

const layer = (count: number) => {
  const channels = Array.from({ length: count }, (_, index) => channel(index));
  return {
    sources: channels,
    channels,
    phasors: [],
    blend: Blending.Additive,
    projection: ProjectionMode.Maximum,
    colormap: ColorMap.Viridis,
    color: null,
    lens: { phasor: undefined },
  } as unknown as LayerState;
};

const RANGE = { minValue: 0, maxValue: 255 };

describe("plane compositor WGSL", () => {
  it("builds the general (render-graph) plane", () => {
    const pool = makeTestPool(2);
    const { material, nodes } = createPlaneNodeMaterial(
      pool,
      RANGE,
      buildChannelUniformData(layer(2), 1, 0, 255),
    );
    expect(fragmentWgsl(material)).toContain("pxBaseVoxel");
    // Resting: the crop uniforms clip nothing until a box is set.
    expect(nodes.uClipMin.value.x).toBeLessThan(-1e29);
    expect(nodes.uClipMax.value.x).toBeGreaterThan(1e29);
  });

  it("builds the fixed-shape intensity plane", () => {
    const pool = makeTestPool(1);
    const { material } = createIntensityPlaneMaterial(
      pool,
      RANGE,
      buildIntensityUniformData(layer(1), 0, 0, 255),
    );
    expect(fragmentWgsl(material)).toContain("pxBaseVoxel");
  });

  it("builds the fixed-shape rgb plane", () => {
    const pool = makeTestPool(3);
    const { material } = createRgbPlaneMaterial(
      pool,
      RANGE,
      buildRgbUniformData(layer(3), 2, 0, 255),
    );
    expect(fragmentWgsl(material)).toContain("pxBaseVoxel");
  });

  // "Smooth slices" is a runtime uniform: every plane carries both the fast
  // one-slot footprint and the seam path's per-corner resolve, and starts off.
  it("carries slice interpolation on every plane, off by default", () => {
    const bundles = [
      createPlaneNodeMaterial(makeTestPool(2), RANGE, buildChannelUniformData(layer(2), 1, 0, 255)),
      createIntensityPlaneMaterial(makeTestPool(1), RANGE, buildIntensityUniformData(layer(1), 0, 0, 255)),
      createRgbPlaneMaterial(makeTestPool(3), RANGE, buildRgbUniformData(layer(3), 2, 0, 255)),
    ];
    for (const { material, nodes } of bundles) {
      expect(nodes.uInterpolate.value).toBe(0);
      const wgsl = fragmentWgsl(material);
      expect(wgsl).toMatch(/BlT3\b/);
      expect(wgsl).toMatch(/BlResStatus\b/);
    }
  });

  // A CUT (an oblique layer in the flat view) samples a 3D pool where the
  // world plane passes: the pixel's voxel is the mesh's lattice position, the
  // resolve is not the slab's, and the atlas filters itself — no bilinear taps.
  it("builds every plane as a cut too", () => {
    const pairs = [
      [
        createPlaneNodeMaterial(makeTestPool(2), RANGE, buildChannelUniformData(layer(2), 1, 0, 255)),
        createPlaneNodeMaterial(makeTestPool(2), RANGE, buildChannelUniformData(layer(2), 1, 0, 255), {
          oblique: true,
        }),
      ],
      [
        createIntensityPlaneMaterial(makeTestPool(1), RANGE, buildIntensityUniformData(layer(1), 0, 0, 255)),
        createIntensityPlaneMaterial(makeTestPool(1), RANGE, buildIntensityUniformData(layer(1), 0, 0, 255), {
          oblique: true,
        }),
      ],
      [
        createRgbPlaneMaterial(makeTestPool(3), RANGE, buildRgbUniformData(layer(3), 2, 0, 255)),
        createRgbPlaneMaterial(makeTestPool(3), RANGE, buildRgbUniformData(layer(3), 2, 0, 255), {
          oblique: true,
        }),
      ],
    ];
    for (const [slab, cut] of pairs) {
      const slabWgsl = fragmentWgsl(slab.material);
      const cutWgsl = fragmentWgsl(cut.material);
      expect(cutWgsl).toContain("pxBaseVoxel");
      expect(cutWgsl).not.toMatch(/BlT3\b/);
      expect(cutWgsl).not.toEqual(slabWgsl);
      expect(cut.material.side).toBe(THREE.DoubleSide);
    }
  });

  // A placement that mirrors the view's DEPTH axis (a NIfTI scan, x mirrored,
  // in the YZ view) turns the quad away from the camera: a one-sided plane is
  // culled and the panel draws nothing.
  it("draws every plane from both sides", () => {
    const sides = [
      createPlaneNodeMaterial(makeTestPool(2), RANGE, buildChannelUniformData(layer(2), 1, 0, 255)),
      createIntensityPlaneMaterial(makeTestPool(1), RANGE, buildIntensityUniformData(layer(1), 0, 0, 255)),
      createRgbPlaneMaterial(makeTestPool(3), RANGE, buildRgbUniformData(layer(3), 2, 0, 255)),
    ].map(({ material }) => material.side);
    expect(sides).toEqual([THREE.DoubleSide, THREE.DoubleSide, THREE.DoubleSide]);
  });
});
