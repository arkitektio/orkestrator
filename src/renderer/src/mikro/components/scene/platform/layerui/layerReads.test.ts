import { describe, expect, it } from "vitest";
import type { LayerState } from "../model/layerModel";
import { layerReads } from "./layerReads";

const layer = (shape: number[], unit: string) =>
  ({
    intensityAxis: "c",
    sourceSlices: [],
    lens: {
      slices: [],
      dataset: { axisNames: ["c", "z", "y", "x"], shape },
      activeAnchors: [{ id: "a", coordinates: { c: 0 }, meaning: { quantity: "ATTENUATION", unit } }],
    },
  }) as unknown as LayerState;

describe("layerReads", () => {
  it("offers a CT's windows where its only channel is the one said to be in Hounsfield units", () => {
    expect(layerReads(layer([1, 40, 512, 512], "HU"))).toMatchObject({ label: "Attenuation", unit: "HU" });
    expect(layerReads(layer([1, 40, 512, 512], "[hnsf'U]")).presets).not.toEqual([]);
  });
  it("offers none for a channel nothing was said of", () => {
    expect(layerReads(layer([2, 40, 512, 512], "HU"), 1).presets).toEqual([]);
    expect(layerReads(layer([2, 40, 512, 512], "HU"), 0).presets).not.toEqual([]);
  });
});
