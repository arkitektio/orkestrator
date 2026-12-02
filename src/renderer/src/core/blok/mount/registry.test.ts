import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";

import { createMountRegistry, mountsWorldBox, type MountBox, type MountEntry } from "./registry";

const mount = (id: string, matrix: THREE.Matrix4, extent: MountBox | null, child?: THREE.Object3D): MountEntry => {
  const object = new THREE.Group();
  object.matrixAutoUpdate = false;
  object.matrix.copy(matrix);
  if (child) object.add(child);
  return { id, label: id, object, extent: () => extent, debugPanel: null };
};

/** Micrometres to metres, as a stage places a mount in µm (z up turned to Y up left out). */
const micrometres = new THREE.Matrix4().makeScale(1e-6, 1e-6, 1e-6);

describe("mountsWorldBox", () => {
  it("places a declared box through the mount's matrix, though nothing is drawn", () => {
    const { extent } = mountsWorldBox([mount("scene", micrometres, { min: [100, 200, 0], max: [300, 400, 0] })]);
    expect(extent?.min.distanceTo(new THREE.Vector3(100e-6, 200e-6, 0))).toBeLessThan(1e-15);
    expect(extent?.max.distanceTo(new THREE.Vector3(300e-6, 400e-6, 0))).toBeLessThan(1e-15);
  });

  it("measures what a mount drew when it declares nothing", () => {
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    const { extent } = mountsWorldBox([mount("video", new THREE.Matrix4(), null, quad)]);
    expect(extent?.min.toArray()).toEqual([-1, -1, 0]);
    expect(extent?.max.toArray()).toEqual([1, 1, 0]);
  });

  it("has no extent for mounts with no size, and spans where they stand", () => {
    const at = new THREE.Matrix4().makeTranslation(3, 0, -2);
    const { extent, origins } = mountsWorldBox([mount("empty", at, null)]);
    expect(extent).toBeNull();
    expect(origins.min.toArray()).toEqual([3, 0, -2]);
  });
});

describe("createMountRegistry", () => {
  it("lists mounts as they come and go, and passes a centre request on", () => {
    const registry = createMountRegistry();
    const changed = vi.fn();
    registry.subscribe(changed);
    const unregister = registry.register(mount("a", new THREE.Matrix4(), null));
    expect(registry.list().map((entry) => entry.id)).toEqual(["a"]);
    const heard = vi.fn();
    registry.onCenterRequest(heard);
    registry.requestCenter(["a"]);
    expect(heard).toHaveBeenCalledWith(["a"]);
    unregister();
    expect(registry.list()).toEqual([]);
    expect(changed).toHaveBeenCalledTimes(2);
  });

  it("switches a mount's debug panel on and off, once each", () => {
    const registry = createMountRegistry();
    const changed = vi.fn();
    registry.subscribe(changed);
    registry.setDebugOpen("scene", true);
    registry.setDebugOpen("scene", true);
    expect(registry.debugOpen()).toEqual(["scene"]);
    registry.setDebugOpen("scene", false);
    expect(registry.debugOpen()).toEqual([]);
    expect(changed).toHaveBeenCalledTimes(2);
  });
});
