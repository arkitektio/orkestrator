import { describe, expect, it } from "vitest";
import type { AnchorLayer } from "./anchorVisibility";
import { onScreen } from "./planViews";

const layer: AnchorLayer = {
  intensityAxis: "c",
  phasorAxis: null,
  channels: [
    { intensityIndex: 1, visible: true },
    { intensityIndex: 0, visible: true },
    { intensityIndex: 2, visible: false },
  ],
  phasors: [],
  renderAxes: { x: "x", y: "y", z: "z" },
  lens: {
    slices: [],
    dataset: { axisNames: ["c", "t", "z", "y", "x"], dataArrays: [{ level: 0, shape: [3, 9, 20, 512, 512] }] },
  },
};
const range = { xRange: [100, 200], yRange: [0, 512], zRange: [0, 20] } as {
  xRange: [number, number];
  yRange: [number, number];
  zRange: [number, number];
};

describe("what a layer has on screen", () => {
  it("is its visible channels, where its sliders stand and what the camera shows", () => {
    expect(onScreen(layer, { t: 4 }, range)).toEqual({
      c: { only: [0, 1] },
      t: { only: [4] },
      x: { from: 100, to: 199 },
      y: { from: 0, to: 511 },
      z: { from: 0, to: 19 },
    });
  });

  it("is one slice in 2D, and everything along what nobody told the range of", () => {
    expect(onScreen(layer, {}, range, 7).z).toEqual({ from: 7, to: 7 });
    expect(onScreen(layer, {})).toEqual({ c: { only: [0, 1] }, t: { only: [0] } });
  });
});
