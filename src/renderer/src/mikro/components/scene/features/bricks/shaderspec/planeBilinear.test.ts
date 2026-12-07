import { describe, expect, it } from "vitest";
import { bilinearWeights, planeFootprint, reconstructBilinear } from "./planeBilinear";

describe("bilinearWeights", () => {
  it("partition of unity", () => {
    for (let fx = 0; fx < 1; fx += 0.1) {
      for (let fy = 0; fy < 1; fy += 0.1) {
        const sum = bilinearWeights([fx, fy]).reduce((a, b) => a + b, 0);
        expect(sum).toBeCloseTo(1, 12);
      }
    }
  });
});

describe("planeFootprint", () => {
  it("a texel centre reads that texel alone", () => {
    const fp = planeFootprint([10.5, 20.5], [256, 256], [256, 256]);
    expect(fp.c0).toEqual([10, 20]);
    expect(fp.f).toEqual([0, 0]);
    expect(reconstructBilinear((x, y) => x * 1000 + y, [10.5, 20.5], [256, 256])).toBe(10020);
  });

  it("reproduces a linear ramp exactly between centres", () => {
    const ramp = (x: number, y: number) => 3 * x - 2 * y + 7;
    for (const v of [
      [10.7, 3.2],
      [100.01, 200.99],
      [1.5, 254.5],
    ] as [number, number][]) {
      // A ramp sampled at centres: value at continuous v is ramp(v − 0.5).
      expect(reconstructBilinear(ramp, v, [256, 256])).toBeCloseTo(ramp(v[0] - 0.5, v[1] - 0.5), 9);
    }
  });

  it("replicates the edge voxel at the volume boundary", () => {
    // Left of the first centre: both corners clamp to 0.
    const low = planeFootprint([0.2, 0.2], [64, 64], [256, 256]);
    expect(low.c0).toEqual([0, 0]);
    expect(low.c1).toEqual([0, 0]);
    expect(low.fast).toBe(true);
    // Right of the last centre: both clamp to shape − 1.
    const high = planeFootprint([63.9, 63.9], [64, 64], [256, 256]);
    expect(high.c0).toEqual([63, 63]);
    expect(high.c1).toEqual([63, 63]);
    expect(high.fast).toBe(true);
  });

  it("stays fast inside a partial edge brick (corners never pass the level extent)", () => {
    // 300 voxels in 256-bricks: the second brick holds 44.
    const fp = planeFootprint([299.9, 10], [300, 300], [256, 256]);
    expect(fp.brick[0]).toBe(1);
    expect(fp.c1[0]).toBe(299);
    expect(fp.fast).toBe(true);
  });

  it("takes the slow path across a brick seam, on either side", () => {
    // Last half texel of brick 0: the upper corner is in brick 1.
    const before = planeFootprint([255.8, 10.5], [512, 512], [256, 256]);
    expect(before.brick[0]).toBe(0);
    expect(before.c1[0]).toBe(256);
    expect(before.fast).toBe(false);
    // First half texel of brick 1: the lower corner is in brick 0.
    const after = planeFootprint([256.2, 10.5], [512, 512], [256, 256]);
    expect(after.brick[0]).toBe(1);
    expect(after.c0[0]).toBe(255);
    expect(after.fast).toBe(false);
    // Interior of a brick: fast.
    expect(planeFootprint([128.3, 10.5], [512, 512], [256, 256]).fast).toBe(true);
  });

  it("the slow band is 1 texel wide per seam", () => {
    let slow = 0;
    const n = 512 * 16;
    for (let i = 0; i < n; i++) {
      const v = (i + 0.5) / 16;
      if (!planeFootprint([v, 100.5], [512, 512], [256, 256]).fast) slow += 1;
    }
    // One seam at 256: the band (255.5, 256.5) is 1 texel = 16 samples.
    expect(slow).toBe(16);
  });
});
