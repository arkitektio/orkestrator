import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { fitScale, fitToExtent, meshSignature } from "./fit";

/** A model as a file might bring it: a 2 × 1 × 0.5 box (in millimeters' worth of units), off its origin. */
const modelled = () => {
  const outer = new THREE.Group();
  const inner = new THREE.Group();
  outer.add(inner);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(2000, 1000, 500), new THREE.MeshStandardMaterial());
  mesh.position.set(300, 700, -100);
  inner.add(mesh);
  return { outer, inner, mesh };
};

const boundsOf = (outer: THREE.Object3D, mesh: THREE.Mesh) => {
  outer.updateWorldMatrix(true, true);
  return new THREE.Box3().setFromObject(mesh);
};

describe("fitToExtent", () => {
  it("scales a model uniformly into its extent, its base centre at the origin", () => {
    const { outer, inner, mesh } = modelled();
    const fit = fitToExtent(outer, inner, [1, 1, 1]);
    expect(fit?.scale).toBeCloseTo(0.0005);
    const box = boundsOf(outer, mesh);
    expect(box.min.y).toBeCloseTo(0);
    expect((box.min.x + box.max.x) / 2).toBeCloseTo(0);
    expect((box.min.z + box.max.z) / 2).toBeCloseTo(0);
    // Uniform: the longest side fills the box, the others keep their proportion.
    expect(box.max.x - box.min.x).toBeCloseTo(1);
    expect(box.max.y - box.min.y).toBeCloseTo(0.5);
  });

  it("fits again the same, whatever fit came before", () => {
    const { outer, inner, mesh } = modelled();
    fitToExtent(outer, inner, [1, 1, 1]);
    fitToExtent(outer, inner, [0.5, 2, 2]);
    const box = boundsOf(outer, mesh);
    expect(box.max.x - box.min.x).toBeCloseTo(0.5);
    expect(box.min.y).toBeCloseTo(0);
  });

  it("leaves a model without an extent as it was made", () => {
    const { outer, inner, mesh } = modelled();
    expect(fitToExtent(outer, inner, null)?.scale).toBe(1);
    expect(boundsOf(outer, mesh).min.y).toBeCloseTo(200);
  });

  it("measures nothing while only a placeholder is drawn", () => {
    const outer = new THREE.Group();
    const inner = new THREE.Group();
    outer.add(inner);
    inner.add(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.12), new THREE.MeshBasicMaterial({ wireframe: true })));
    expect(fitToExtent(outer, inner, [1, 1, 1])).toBeNull();
  });
});

describe("meshSignature", () => {
  it("changes when a model arrives, not when it moves", () => {
    const { inner, mesh } = modelled();
    const before = meshSignature(inner);
    mesh.rotation.y = 1;
    expect(meshSignature(inner)).toBe(before);
    inner.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1)));
    expect(meshSignature(inner)).not.toBe(before);
  });
});

describe("fitScale", () => {
  it("is 1 without an extent and the tightest side's ratio with one", () => {
    expect(fitScale(new THREE.Vector3(1, 1, 1), null)).toBe(1);
    expect(fitScale(new THREE.Vector3(2, 1, 1), [1, 1, 1])).toBe(0.5);
  });
});
