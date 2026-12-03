import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { createStore } from "zustand/vanilla";
import { createViewSlice, type ViewSlice } from "./viewSlice";
import type { LayerState } from "../../model/layerModel";

const build = () => createStore<ViewSlice>((set, get) => createViewSlice(set, get));

/** A placed 100×50 (x×y) layer, one slice deep, at the origin. */
const layer = {
  id: "well",
  asAffine: { matrix: [[1, 0, 0, 0]], inputAxes: ["x"], outputAxes: ["x"], total: true },
  affineMatrix: null,
  xAxis: "x",
  yAxis: "y",
  zAxis: "z",
  intensityAxis: null,
  lens: { axisNames: ["z", "y", "x"], shape: [1, 50, 100] },
} as unknown as LayerState;

const canvasFor = (store: ReturnType<typeof build>) => {
  const camera = new THREE.OrthographicCamera(-400, 400, 300, -300, 0.1, 10000);
  camera.position.set(1000, 1000, 500);
  const invalidate = vi.fn();
  store.getState().registerCanvas({
    camera,
    controls: null,
    size: { width: 800, height: 600 },
    invalidate,
  } as never);
  return camera;
};

describe("fitToLayer", () => {
  it("frames a layer with nothing mounted from its metadata box", () => {
    // A well off screen has no pool, so no mounted object to frame.
    const store = build();
    const camera = canvasFor(store);
    store.getState().fitToLayer("well", layer);
    expect(camera.position.x).toBeCloseTo(50);
    expect(camera.position.y).toBeCloseTo(25);
  });

  it("still says so when it has neither", () => {
    const store = build();
    canvasFor(store);
    expect(() => store.getState().fitToLayer("well")).toThrow(/not found/);
  });
});
