import { describe, expect, it } from "vitest";
import type { LayerState } from "../../platform/model/layerModel";
import { mirrorLayer, mirrorLayers } from "./layerMirror";

const channels = [{ transfer: { climMin: 0, climMax: 100 } }];

const layer = (overrides: Record<string, unknown>) =>
  ({
    id: "l1",
    visible: true,
    climMin: 0,
    climMax: 100,
    channels,
    xAxis: "x",
    yAxis: "y",
    zAxis: "z",
    affineMatrix: [[1, 0, 0, 0]],
    ...overrides,
  }) as unknown as LayerState;

describe("mirrorLayer", () => {
  it("copies how the layer looks", () => {
    const nextChannels = [{ transfer: { climMin: 5, climMax: 50 } }];
    const source = layer({ climMin: 5, climMax: 50, channels: nextChannels, visible: false });
    const target = layer({});
    const mirrored = mirrorLayer(source, target);
    expect(mirrored).toMatchObject({ climMin: 5, climMax: 50, visible: false });
    // By identity: the panel draws with the very objects the 3D scope does.
    expect(mirrored?.channels).toBe(nextChannels);
  });

  it("never copies where the layer is: axes and affine derive from each panel's view", () => {
    const source = layer({ climMin: 5, xAxis: "x", yAxis: "z", zAxis: "y", affineMatrix: [[0, 1, 0, 0]] });
    const target = layer({ xAxis: "x", yAxis: "y", zAxis: "z" });
    const mirrored = mirrorLayer(source, target);
    expect(mirrored).toMatchObject({ yAxis: "y", zAxis: "z", affineMatrix: [[1, 0, 0, 0]] });
  });

  it("returns null when the look already matches, so a sync settles", () => {
    expect(mirrorLayer(layer({}), layer({}))).toBeNull();
  });

  it("does not invent a field the source lacks", () => {
    const target = layer({ opacity: 0.5 });
    expect(mirrorLayer(layer({}), target)).toBeNull();
  });
});

describe("mirrorLayers", () => {
  it("pairs layers by id and skips those the 3D scope does not have", () => {
    const sources = [layer({ id: "a", climMax: 9 }), layer({ id: "b" })];
    const targets = [layer({ id: "a" }), layer({ id: "b" }), layer({ id: "c", climMax: 1 })];
    const changed = mirrorLayers(sources, targets);
    expect(changed.map((entry) => entry.id)).toEqual(["a"]);
    expect(changed[0].climMax).toBe(9);
  });
});
