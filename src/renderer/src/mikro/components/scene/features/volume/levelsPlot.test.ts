import { describe, expect, it } from "vitest";
import { areaPath, focusRange, gammaAt, midFraction, PLOT_HEIGHT } from "./levelsPlot";

const CT = { min: -1024, max: 3071 };

describe("focusRange", () => {
  it("leaves a long bright tail out, and never the window", () => {
    const shown = focusRange(CT, -1000, 600, { min: -160, max: 240 });
    expect(shown.min).toBe(-1024);
    expect(shown.max).toBeCloseTo(728);
    expect(focusRange(CT, -1000, 600, { min: -500, max: 1300 }).max).toBeGreaterThan(1300);
    expect(focusRange(CT, -1000, 600, { min: -2000, max: 240 }).min).toBe(-2000);
  });
  it("is all of the data where its spread is not known, or is none", () => {
    expect(focusRange(CT, null, null, { min: 0, max: 80 })).toEqual(CT);
    expect(focusRange(CT, 0, 0, { min: 0, max: 80 })).toEqual(CT);
  });
});

describe("areaPath", () => {
  it("puts counts at the middle of their bin, whether the bins are edges or centres", () => {
    const data = { min: 0, max: 10 };
    const edges = areaPath([0, 5, 10], [1, 3], data, data);
    expect(edges).toBe(areaPath([2.5, 7.5], [1, 3], data, data));
    expect(edges.startsWith(`M25.00 ${PLOT_HEIGHT}`)).toBe(true);
    expect(areaPath([], [], data, data)).toBe("");
  });
});

it("solves the gamma for where the midtone is dragged", () => {
  expect(gammaAt(midFraction(1.7))).toBeCloseTo(1.7);
});
