// @vitest-environment jsdom
import { renderHook } from "@testing-library/react";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { computeSceneVisibility } from "./visibility";
import { useTrackableRegistration } from "./useLayerTrackable";
import type { LayerState } from "../model/layerModel";
import type { TrackableObject } from "../stores/viewerStore";

/** The store's trackable set, with the identity semantics subscribers rely on. */
const makeRegistry = () => {
  let trackables = new Set<TrackableObject>();
  let publishes = 0;
  return {
    get trackables() {
      return trackables;
    },
    get publishes() {
      return publishes;
    },
    register: (trackable: TrackableObject) => {
      trackables = new Set(trackables).add(trackable);
      publishes += 1;
    },
    unregister: (trackable: TrackableObject) => {
      trackables = new Set(trackables);
      trackables.delete(trackable);
      publishes += 1;
    },
  };
};

const LAYER: LayerState = {
  id: "layer-1",
  affineMatrix: null,
  xAxis: "x",
  yAxis: "y",
  zAxis: null,
  intensityAxis: null,
  lens: { axisNames: ["y", "x"], shape: [50, 100] },
} as unknown as LayerState;

const camera = () => {
  const cam = new THREE.OrthographicCamera(-100, 100, 50, -50, 0.1, 1000);
  cam.position.set(50, 25, 10);
  cam.lookAt(50, 25, 0);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
  return new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
};

const rangesOf = (trackables: Iterable<TrackableObject>) =>
  computeSceneVisibility({
    projScreenMatrix: camera(),
    viewportSize: { width: 200, height: 100 },
    trackables,
    layers: [LAYER],
  }).ranges;

const mesh = () => {
  const object = new THREE.Mesh(new THREE.BoxGeometry(100, 50, 1));
  object.position.set(50, 25, 0);
  object.updateMatrixWorld(true);
  return object;
};

describe("useTrackableRegistration", () => {
  it("publishes the trackables again when the object mounts after the registration", () => {
    const registry = makeRegistry();
    const ref: { current: THREE.Object3D | null } = { current: null };
    const { rerender } = renderHook(() =>
      useTrackableRegistration(registry.register, registry.unregister, "layer", "layer-1", ref),
    );
    // Registered, but nothing is mounted: the layer has no view range, which
    // is why its first plan is the coarsest level.
    const before = registry.trackables;
    expect(before.size).toBe(1);
    expect(rangesOf(before)["layer-1"]).toBeUndefined();

    // The group mounts (pool ready, material compiled) in a later commit.
    ref.current = mesh();
    rerender();
    expect(registry.trackables).not.toBe(before); // what the visibility tracker subscribes to
    expect(registry.trackables.size).toBe(1);
    expect(rangesOf(registry.trackables)["layer-1"]).toBeDefined();
  });

  it("publishes again when the object unmounts and when another one takes its place", () => {
    const registry = makeRegistry();
    const ref: { current: THREE.Object3D | null } = { current: mesh() };
    const { rerender } = renderHook(() =>
      useTrackableRegistration(registry.register, registry.unregister, "layer", "layer-1", ref),
    );
    const mounted = registry.trackables;
    ref.current = null; // the pool was rebuilt: the layer draws nothing for a while
    rerender();
    const empty = registry.trackables;
    expect(empty).not.toBe(mounted);
    ref.current = mesh();
    rerender();
    expect(registry.trackables).not.toBe(empty);
    expect(registry.trackables.size).toBe(1);
  });

  it("stays quiet across renders that change nothing", () => {
    const registry = makeRegistry();
    const ref: { current: THREE.Object3D | null } = { current: mesh() };
    const { rerender } = renderHook(() =>
      useTrackableRegistration(registry.register, registry.unregister, "layer", "layer-1", ref),
    );
    const publishes = registry.publishes;
    rerender();
    rerender();
    expect(registry.publishes).toBe(publishes);
  });

  it("follows the id, and leaves nothing behind on unmount", () => {
    const registry = makeRegistry();
    const ref: { current: THREE.Object3D | null } = { current: mesh() };
    const { rerender, unmount } = renderHook(
      ({ id }: { id: string }) =>
        useTrackableRegistration(registry.register, registry.unregister, "layer", id, ref),
      { initialProps: { id: "a" } },
    );
    rerender({ id: "b" });
    expect([...registry.trackables].map((t) => t.id)).toEqual(["b"]);
    unmount();
    expect(registry.trackables.size).toBe(0);
  });
});
