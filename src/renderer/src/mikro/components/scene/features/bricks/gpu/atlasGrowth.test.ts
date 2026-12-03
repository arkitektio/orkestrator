import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import {
  chooseGrowableSlotGrid,
  chooseSlotGrid,
  commitAtlasGrowth,
  createBrickAtlas,
  planAtlasGrowth,
  type AtlasGrowth,
} from "./brickAtlas";
import { atlasNodesFor } from "./atlasNodes";
import { BrickPoolState } from "../octree/brickPoolState";
import type { SceneRenderer } from "../../../platform/gpu/sceneRenderer";
import type { Vec3 } from "../../../platform/coords/levelGeometry";

const reach = (grid: Vec3, maxSlots: Vec3) => grid[0] * grid[1] * maxSlots[2];

describe("chooseGrowableSlotGrid", () => {
  // 3D, one channel: a 66³ slot, 31 slots per axis under a 2048 extent.
  const MAX_3D: Vec3 = [31, 31, 31];

  it("keeps today's grid when its own z room already reaches the ceiling", () => {
    // A small pyramid: its ceiling is a few slots, and today's factorization
    // has room for them. Allocation must stay byte-identical to before.
    const exact = chooseSlotGrid(65, MAX_3D, 1);
    expect(chooseGrowableSlotGrid(65, MAX_3D, 1, 120)).toEqual(exact);
  });

  it("keeps today's grid when there is no ceiling", () => {
    expect(chooseGrowableSlotGrid(202, MAX_3D, 1, 0)).toEqual(chooseSlotGrid(202, MAX_3D, 1));
  });

  it("sizes x·y so z alone reaches the ceiling, and never starts past the request", () => {
    // Cases where one layer of the ceiling's grid fits the request: a z-only
    // grow reaches at most z-room × the start (31× here), see the fallback.
    for (const [desired, ceiling] of [
      [65, 2000],
      [202, 6000],
      [500, 14000],
    ] as const) {
      const { slotGrid, capacity } = chooseGrowableSlotGrid(desired, MAX_3D, 1, ceiling);
      expect(capacity).toBe(slotGrid[0] * slotGrid[1] * slotGrid[2]);
      expect(capacity).toBeLessThanOrEqual(desired);
      expect(slotGrid[0]).toBeLessThanOrEqual(MAX_3D[0]);
      expect(slotGrid[1]).toBeLessThanOrEqual(MAX_3D[1]);
      expect(reach(slotGrid, MAX_3D)).toBeGreaterThanOrEqual(
        Math.min(ceiling, MAX_3D[0] * MAX_3D[1] * MAX_3D[2]),
      );
    }
  });

  it("starts at most one z-layer below the request", () => {
    const { slotGrid, capacity } = chooseGrowableSlotGrid(65, MAX_3D, 1, 2000);
    expect(65 - capacity).toBeLessThan(slotGrid[0] * slotGrid[1]);
  });

  it("falls back to today's grid when one growable layer is already past the request", () => {
    // A ceiling so far above a tiny request that one layer overshoots it.
    const exact = chooseSlotGrid(4, MAX_3D, 1);
    expect(chooseGrowableSlotGrid(4, MAX_3D, 1, 14000)).toEqual(exact);
  });

  it("honours the P16 coarsest-level floor", () => {
    const { capacity } = chooseGrowableSlotGrid(70, MAX_3D, 90, 2000);
    expect(capacity).toBeGreaterThanOrEqual(90);
  });
});

describe("planAtlasGrowth", () => {
  const spec = { payload: [4, 4, 4], border: 1, stored: [6, 6, 6], channelCount: 1 } as never;
  const atlas = () =>
    createBrickAtlas({
      spec,
      dtype: "uint8",
      desiredSlots: 8,
      ceilingSlots: 200,
      maxExtent: 60, // 10 slots per axis
      filter: "linear",
    });

  it("adds z-layers only, up to the target and never past it", () => {
    const a = atlas();
    const [gx, gy] = a.slotGrid;
    const plan = planAtlasGrowth(a, 100)!;
    expect(plan.slotGrid[0]).toBe(gx);
    expect(plan.slotGrid[1]).toBe(gy);
    expect(plan.capacity).toBeLessThanOrEqual(100);
    expect(plan.capacity).toBeGreaterThan(a.capacity);
    expect(plan.size).toEqual([gx * 6, gy * 6, plan.slotGrid[2] * 6]);
    expect(plan.byteLength).toBe(plan.size[0] * plan.size[1] * plan.size[2]);
    a.texture.dispose();
  });

  it("is null when the target is not a whole z-layer more", () => {
    const a = atlas();
    expect(planAtlasGrowth(a, a.capacity)).toBeNull();
    expect(planAtlasGrowth(a, a.capacity + a.slotGrid[0] * a.slotGrid[1] - 1)).toBeNull();
    a.texture.dispose();
  });

  it("stops at the z room", () => {
    const a = atlas();
    const plan = planAtlasGrowth(a, 1_000_000)!;
    expect(plan.slotGrid[2]).toBe(a.maxSlots[2]);
    a.texture.dispose();
  });
});

describe("commitAtlasGrowth", () => {
  const spec = { payload: [4, 4, 4], border: 1, stored: [6, 6, 6], channelCount: 1 } as never;

  it("copies the WHOLE old texture to the origin and switches every material over", () => {
    const atlas = createBrickAtlas({
      spec,
      dtype: "float32",
      desiredSlots: 8,
      ceilingSlots: 200,
      maxExtent: 60,
      filter: "linear",
      computeStorage: true,
    });
    const nodes = atlasNodesFor(atlas);
    const oldTexture = atlas.texture;
    const oldSize = [...atlas.size];
    const dispose = vi.spyOn(oldTexture, "dispose");
    const plan = planAtlasGrowth(atlas, 100)!;
    const grown = new THREE.Data3DTexture(null, plan.size[0], plan.size[1], plan.size[2]);
    const copy = vi.fn();
    const renderer = { copyTextureToTexture: copy } as unknown as SceneRenderer;
    const growth: AtlasGrowth = { atlas, plan, texture: grown, ready: Promise.resolve(true) };

    commitAtlasGrowth(renderer, growth);

    expect(copy).toHaveBeenCalledTimes(1);
    const [src, dst, region, origin] = copy.mock.calls[0];
    expect(src).toBe(oldTexture);
    expect(dst).toBe(grown);
    // All of it: the backend copies ONE slice when no region is given.
    expect([region.min.x, region.min.y, region.min.z]).toEqual([0, 0, 0]);
    expect([region.max.x, region.max.y, region.max.z]).toEqual(oldSize);
    expect([origin.x, origin.y, origin.z]).toEqual([0, 0, 0]);

    expect(atlas.texture).toBe(grown);
    expect(atlas.slotGrid).toEqual(plan.slotGrid);
    expect(atlas.capacity).toBe(plan.capacity);
    expect(atlas.size).toEqual(plan.size);
    expect(atlas.byteLength).toBe(plan.byteLength);
    // The shared nodes every material samples through follow in the same step.
    expect(nodes.texture.value).toBe(grown);
    expect(nodes.texels.value.toArray()).toEqual(plan.size);
    expect(dispose).toHaveBeenCalled();
    grown.dispose();
  });

  it("makes a grown texture exactly like the first (storage flag, dataReady, filters)", async () => {
    const { beginAtlasGrowth } = await import("./brickAtlas");
    const atlas = createBrickAtlas({
      spec,
      dtype: "float32",
      desiredSlots: 8,
      ceilingSlots: 200,
      maxExtent: 60,
      filter: "linear",
      computeStorage: true,
    });
    const renderer = {} as SceneRenderer; // no device: the scopes are skipped
    const growth = beginAtlasGrowth(renderer, atlas, planAtlasGrowth(atlas, 100)!);
    await expect(growth.ready).resolves.toBe(true);
    const a = atlas.texture as THREE.Data3DTexture & { isStorageTexture?: boolean };
    const b = growth.texture as THREE.Data3DTexture & { isStorageTexture?: boolean };
    expect(b.isStorageTexture).toBe(true);
    expect(b.isStorageTexture).toBe(a.isStorageTexture);
    expect(b.source.dataReady).toBe(false);
    expect([b.format, b.type, b.minFilter, b.magFilter]).toEqual([
      a.format,
      a.type,
      a.minFilter,
      a.magFilter,
    ]);
    expect(b.generateMipmaps).toBe(false);
    growth.texture.dispose();
    atlas.texture.dispose();
  });
});

describe("BrickPoolState.grow", () => {
  it("keeps every resident where it is and hands out the new slots, lowest first", () => {
    const state = new BrickPoolState([2, 2, 1]);
    const never = { has: () => false };
    const placed = ["a", "b", "c", "d"].map((key) => state.acquire(key, never)!.slot);
    expect(state.acquire("e", { has: () => true })).toBeNull(); // full, all protected

    state.grow([2, 2, 3]);
    expect(state.capacity).toBe(12);
    for (const [i, key] of ["a", "b", "c", "d"].entries()) {
      expect(state.slotOf(key)).toEqual(placed[i]);
    }
    const next = state.acquire("e", { has: () => true })!;
    expect(next.evictedKey).toBeNull();
    expect(next.slot.index).toBe(4);
    expect(next.slot.coords).toEqual([0, 0, 1]);
  });

  it("hands out slots that were already free before the new ones", () => {
    const state = new BrickPoolState([2, 1, 1]);
    const never = { has: () => false };
    state.acquire("a", never);
    state.grow([2, 1, 2]);
    expect(state.acquire("b", never)!.slot.index).toBe(1);
    expect(state.acquire("c", never)!.slot.index).toBe(2);
  });

  it("refuses anything but more z", () => {
    const state = new BrickPoolState([2, 2, 2]);
    expect(() => state.grow([3, 2, 2])).toThrow();
    expect(() => state.grow([2, 2, 1])).toThrow();
  });
});
