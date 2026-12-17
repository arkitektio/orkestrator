import * as THREE from "three";
import { describe, expect, it } from "vitest";

import { capsuleVoxels } from "../tools/raster";
import { cutVoxels, isFrameOblique, sampleCut, voxelAtWorld } from "./cut";
import { planeAtWorld, sliceOnScreen, type PlaneFrame } from "./planeMapping";

/** A (z, y, x) mask of `shape`, placed by `affine` (lattice x, y, z → world). */
const frameOf = (shape: [number, number, number], affine: THREE.Matrix4): PlaneFrame =>
  ({
    grid: { axes: [], chunks: [8, 8, 8], levels: [{ shape }] },
    latticeToWorld: affine,
    worldToLattice: affine.clone().invert(),
    xAxis: 2,
    yAxis: 1,
    zAxis: 0,
    fixed: [0, 0, 0],
  }) as unknown as PlaneFrame;

const collect = (frame: PlaneFrame, viewZ: number, shape: Parameters<typeof cutVoxels>[2], slice: number | null) => {
  const out: [number, number, number][] = [];
  cutVoxels(frame, viewZ, shape, slice, (i, j, k) => out.push([i, j, k]));
  return out;
};
const centre = (frame: PlaneFrame, [i, j, k]: [number, number, number]) =>
  new THREE.Vector3(i + 0.5, j + 0.5, k + 0.5).applyMatrix4(frame.latticeToWorld);

describe("cutVoxels", () => {
  it("paints what the lattice brush painted on a plain stack", () => {
    const frame = frameOf([4, 32, 32], new THREE.Matrix4());
    const ours = collect(frame, 2.5, { kind: "capsule", a: [10.2, 12.7], b: [14.9, 13.1], radius: 3 }, 2);
    const theirs: string[] = [];
    capsuleVoxels([10.2, 12.7], [14.9, 13.1], 3, { width: 32, height: 32 }, (x, y) => theirs.push(`${x},${y},2`));
    expect(ours.map((v) => v.join(",")).sort()).toEqual(theirs.sort());
  });

  it("stays round in the world on a sheared stack", () => {
    // x leans with y: a lattice disc would be a slanted ellipse on screen.
    const shear = new THREE.Matrix4().set(1, 0.8, 0, 0, 0, 1, 0, 0, 0, 0, 2, 0, 0, 0, 0, 1);
    const frame = frameOf([4, 40, 40], shear);
    const at: [number, number] = [25, 15];
    const radius = 4;
    const painted = collect(frame, 3, { kind: "capsule", a: at, b: at, radius }, 1);
    for (const voxel of painted) {
      const c = centre(frame, voxel);
      expect(Math.hypot(c.x - at[0], c.y - at[1])).toBeLessThanOrEqual(radius + 1e-9);
      expect(voxel[2]).toBe(1);
    }
    // And every voxel of the slice whose centre is inside is painted.
    const set = new Set(painted.map((v) => v.join(",")));
    for (let j = 0; j < 40; j++)
      for (let i = 0; i < 40; i++) {
        const c = centre(frame, [i, j, 1]);
        if (Math.hypot(c.x - at[0], c.y - at[1]) < radius - 1e-9) expect(set.has(`${i},${j},1`)).toBe(true);
      }
  });

  it("keeps the ball round where the slices are shifted against each other", () => {
    // Each slice sits 1.5 further along x: the old ball leaned with it.
    const shear = new THREE.Matrix4().set(1, 0, 1.5, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
    const frame = frameOf([12, 30, 40], shear);
    const painted = collect(frame, 6, { kind: "ball", a: [20, 15], b: [20, 15], radius: 3 }, 5);
    expect(new Set(painted.map((v) => v[2])).size).toBeGreaterThan(1);
    for (const voxel of painted.filter((v) => !(v[0] === 11 && v[1] === 15))) {
      const c = centre(frame, voxel);
      expect(Math.hypot(c.x - 20, c.y - 15, c.z - 6)).toBeLessThanOrEqual(3 + 1e-9);
    }
  });

  it("paints what the plane cuts on a tilted stack, across slices", () => {
    // Tilted 40° about y: the view's plane runs through many slices.
    const tilt = new THREE.Matrix4().makeRotationY((40 * Math.PI) / 180);
    const frame = frameOf([30, 30, 30], tilt.clone().setPosition(0, 0, 0));
    expect(isFrameOblique(frame)).toBe(true);
    expect(sliceOnScreen(frame, 5)).toBeNull();
    const painted = collect(frame, 5, { kind: "capsule", a: [8, 10], b: [8, 10], radius: 4 }, null);
    expect(painted.length).toBeGreaterThan(0);
    expect(new Set(painted.map((v) => v[2])).size).toBeGreaterThan(1);
    for (const voxel of painted) {
      const c = centre(frame, voxel);
      // The plane passes through the voxel: its centre within half its depth.
      expect(Math.abs(c.z - 5)).toBeLessThanOrEqual((Math.abs(Math.sin(0.698)) + Math.abs(Math.cos(0.698))) / 2 + 1e-6);
    }
    // The voxel under the pointer is the one the view shows there.
    const under = voxelAtWorld(frame, new THREE.Vector3(8, 10, 5))!;
    expect(painted.map((v) => v.join(","))).toContain(under.join(","));
    expect(planeAtWorld(frame, new THREE.Vector3(8, 10, 5), 5)!.plane.fixed[0]).toBe(under[2]);
  });
});

describe("sampleCut", () => {
  it("reads at each sample the voxel the plane passes through there", () => {
    const tilt = new THREE.Matrix4().makeRotationX(0.5).setPosition(1, 2, 0);
    const frame = frameOf([20, 20, 20], tilt);
    const read = (i: number, j: number, k: number) => 1 + i + 100 * j + 10000 * k;
    const rect = { x: 2, y: 3, width: 8, height: 6 };
    const ids = sampleCut(frame, 4, rect, 8, 6, read);
    for (const [c, r] of [[0, 0], [3, 2], [7, 5]]) {
      const v = voxelAtWorld(frame, new THREE.Vector3(rect.x + c + 0.5, rect.y + r + 0.5, 4));
      expect(ids[r * 8 + c]).toBe(v ? read(...v) : 0);
    }
  });
});
