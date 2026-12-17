import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { anchorPose } from "./anchors";

describe("anchorPose", () => {
  it("is where the point is in the agent's frame, without the scale its look is fitted with", () => {
    const frame = new THREE.Group();
    frame.position.set(5, 0, 0);
    const look = new THREE.Group();
    look.scale.setScalar(0.5);
    const point = new THREE.Group();
    point.position.set(0, 2, 0);
    frame.add(look.add(point));

    const pose = anchorPose({ frame, points: new Map([["tray", point]]) }, "tray")!;

    expect(new THREE.Vector3().setFromMatrixPosition(pose).toArray()).toEqual([0, 1, 0]);
    expect(new THREE.Vector3().setFromMatrixScale(pose).x).toBeCloseTo(1);
    expect(anchorPose(undefined, "tray")).toBeNull();
  });
});
