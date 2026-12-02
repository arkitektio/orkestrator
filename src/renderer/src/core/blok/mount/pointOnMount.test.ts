import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";

vi.mock("@arkitektio/bsx/renderer/bloks/scene/context", () => ({ useSceneNotice: () => {}, useSceneStoreApi: () => null }));

import { stageMatrix, spatialSlots } from "./frame";
import { pointOnMount } from "./MountGroup";

/** A group placed as a mount of a (y, x) µm space is, by its steps. */
const mountOf = (transform?: unknown) => {
  const frame = {
    reference: "stage",
    axes: [
      { name: "y", type: "SPACE", unit: "µm" },
      { name: "x", type: "SPACE", unit: "µm" },
    ],
  };
  const { rows, error } = stageMatrix(frame, transform);
  expect(error).toBeNull();
  const group = new THREE.Group();
  group.matrixAutoUpdate = false;
  group.matrix.set(...(rows.flat() as Parameters<THREE.Matrix4["set"]>));
  group.updateMatrixWorld(true);
  return { group, slots: spatialSlots(frame.axes) };
};

/** A camera straight above a stage point (meters), as the Scene's top view stands. */
const above = (x: number, z: number) => {
  const camera = new THREE.PerspectiveCamera(40, 1, 1e-7, 1);
  camera.position.set(x, 1e-3, z + 1e-9);
  camera.lookAt(x, 0, z);
  camera.updateMatrixWorld(true);
  return camera;
};

const clickAt = (transform: unknown, stage: { x: number; z: number }) => {
  const { group, slots } = mountOf(transform);
  const local = pointOnMount(group, above(stage.x, stage.z), new THREE.Vector2(0, 0));
  expect(local).not.toBeNull();
  const coordinates = [local![0], local![1], 0];
  return Object.fromEntries([...slots].map(([name, slot]) => [name, coordinates[slot]]));
};

describe("pointOnMount", () => {
  it("answers a click in the frame's own axes and unit", () => {
    // x = 300 µm, y = 40 µm stands at stage (3e-4, 0, −4e-5): z up turned to Y up.
    const at = clickAt(undefined, { x: 3e-4, z: -4e-5 });
    expect(at.x).toBeCloseTo(300, 3);
    expect(at.y).toBeCloseTo(40, 3);
  });

  it("comes back through the mount's transform", () => {
    // Translated by (y −78, x 196): the stage point of x = 300 is local x = 104.
    const at = clickAt([{ kind: "TRANSLATION", translation: [-78, 196] }], { x: 3e-4, z: -4e-5 });
    expect(at.x).toBeCloseTo(104, 3);
    expect(at.y).toBeCloseTo(118, 3);
  });
});
