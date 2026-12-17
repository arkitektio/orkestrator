import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { type StageHandle, landing, settle, thingAt } from "./landing";

const box = (size: [number, number, number], at: [number, number, number], userData: object) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshBasicMaterial());
  mesh.position.set(...at);
  mesh.userData = userData;
  return mesh;
};

/**
 * A 100×100 px canvas looking straight down from 5 m over the origin; a 1 m × 0.9 m × 1 m
 * bench (dynamic slots) at x = 2, a rack (fixed slots) on it, and a plate (takes nothing) at x = −2.
 */
const stage = (): StageHandle => {
  const camera = new THREE.PerspectiveCamera(90, 1, 0.01, 100);
  camera.position.set(0, 5, 0);
  camera.up.set(0, 0, -1);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const scene = new THREE.Scene();
  scene.add(box([1, 0.9, 1], [2, 0.45, 0], { agent: "bench", carries: "dynamic" }));
  scene.add(box([0.2, 0.1, 0.2], [2.3, 0.95, 0.3], { agent: "rack", carries: "fixed" }));
  scene.add(box([0.5, 0.02, 0.5], [-2, 0.01, 0], { agent: "plate" }));
  scene.updateMatrixWorld();
  const canvas = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }) } as unknown as HTMLCanvasElement;
  return { camera, scene, canvas };
};

/** The pixel over world (x, 0, z): the view spans 10 m at the floor (90° from 5 m). */
const pixelOver = (x: number, z: number) => ({ clientX: 50 + (x / 5) * 50, clientY: 50 + (z / 5) * 50 });

describe("landing", () => {
  it("puts a drop beside the bench on the floor", () => {
    const at = landing(stage(), pixelOver(-1, 1), new Set());
    expect(at.carrier).toBeNull();
    expect(at.point.y).toBeCloseTo(0);
    expect(at.point.x).toBeCloseTo(-1);
    expect(at.point.z).toBeCloseTo(1);
  });

  it("puts a drop over the bench on its top, and says it is the bench's", () => {
    const at = landing(stage(), pixelOver(2, 0), new Set());
    expect(at.carrier).toBe("bench");
    expect(at.point.y).toBeCloseTo(0.9);
    // The ray aimed at floor x = 2 meets the top 0.9 m up, sooner: at x = 2 × (5 − 0.9) / 5.
    expect(at.point.x).toBeCloseTo(1.64);
  });

  it("lands a drop over the rack in the rack", () => {
    // Aimed so the ray meets the rack's top (1.0 m up, x 2.2…2.4, z 0.2…0.4): floor x 2.875, z 0.375.
    expect(landing(stage(), pixelOver(2.875, 0.375), new Set()).carrier).toBe("rack");
  });

  it("goes through what takes nothing to the floor beneath", () => {
    const at = landing(stage(), pixelOver(-2, 0), new Set());
    expect(at.carrier).toBeNull();
    expect(at.point.y).toBeCloseTo(0);
  });

  it("never lands a thing on itself or on what it carries", () => {
    // The bench and the rack on it are dragged together: over the rack is the floor.
    const at = landing(stage(), pixelOver(2.875, 0.375), new Set(["bench", "rack"]));
    expect(at.carrier).toBeNull();
    expect(at.point.y).toBeCloseTo(0);
  });
});

describe("settle", () => {
  it("drops a thing let go above the bench onto its top", () => {
    const at = settle(stage().scene, new THREE.Vector3(1.8, 1.6, -0.2), new Set());
    expect(at.carrier).toBe("bench");
    expect(at.point.y).toBeCloseTo(0.9);
    expect(at.point.x).toBeCloseTo(1.8);
  });

  it("drops a thing let go in the open onto the floor", () => {
    const at = settle(stage().scene, new THREE.Vector3(0, 1.2, 3), new Set());
    expect(at.carrier).toBeNull();
    expect(at.point.y).toBeCloseTo(0);
  });
});

describe("thingAt", () => {
  it("finds what is under the pointer, also what takes nothing", () => {
    expect(thingAt(stage(), pixelOver(-2, 0))).toBe("plate");
    expect(thingAt(stage(), pixelOver(2, 0))).toBe("bench");
    expect(thingAt(stage(), pixelOver(0, 2))).toBeNull();
  });
});
