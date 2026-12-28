import { describe, expect, it } from "vitest";
import { headlight, remainingStride } from "./labelMarch";

const march = (rayLen: number, maxSteps: number, hop: (at: number, step: number) => number) => {
  let at = 0;
  const strides: number[] = [];
  for (let step = 0; step < maxSteps && at <= rayLen; step++) {
    const stride = remainingStride(rayLen, at, step, maxSteps);
    strides.push(stride);
    at += Math.max(stride, hop(at, step));
  }
  return { at, strides };
};

describe("remainingStride", () => {
  it("crosses the ray within the budget, whatever was hopped", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const hop = (at: number, step: number) => ((step * 7919 + seed * 104729) % 13 === 0 ? 3 + (at % 5) : 0);
      expect(march(300, 64, hop).at).toBeGreaterThanOrEqual(300 - 1e-9);
    }
  });

  it("never steps longer than the fixed floor did, and finer after a hop", () => {
    const { strides } = march(300, 64, (_, step) => (step === 3 ? 100 : 0));
    for (const stride of strides) expect(stride).toBeLessThanOrEqual(300 / 64 + 1e-9);
    expect(strides[10]).toBeLessThan((300 / 64) * 0.75);
  });
});

describe("headlight", () => {
  it("is 1 face on, 0 edge on, and 1 where there is no surface", () => {
    expect(headlight([0, 0, -2], [0, 0, 1], [1, 1, 1])).toBeCloseTo(1);
    expect(headlight([1, 0, 0], [0, 0, 1], [1, 1, 1])).toBeCloseTo(0);
    expect(headlight([0, 0, 0], [0, 0, 1], [1, 1, 1])).toBe(1);
  });

  it("measures the angle in the world, not in voxels", () => {
    // A 45° plane in the WORLD, over voxels four times taller than wide.
    const voxel: [number, number, number] = [1, 1, 4];
    const gradient: [number, number, number] = [1, 0, 4]; // world normal (1, 0, 1)
    expect(headlight(gradient, [0, 0, 1], voxel)).toBeCloseTo(Math.SQRT1_2);
  });
});
