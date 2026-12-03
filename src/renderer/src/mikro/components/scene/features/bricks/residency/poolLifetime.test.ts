import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createStore, type StoreApi } from "zustand/vanilla";
import type { LayerNodePlan } from "../octree/nodePlanning";
import type { LayerState } from "../../../platform/model/layerModel";
import type { SceneState } from "../../../platform/stores/sceneStore";
import type { ViewerState } from "../../../platform/stores/viewerStore";
import type { BrickSlice } from "../store/brickSlice";
import type { RepackDispatcher } from "../octree/repackDispatcher";
import { OFFSCREEN_POOL_GRACE_MS } from "./poolLifecycle";

// The device budget, settable per test: pools are made and released against it.
const budget = vi.hoisted(() => ({ bytes: 512 * 1024 * 1024 }));
vi.mock("../../../platform/quality/lodPlanning", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../platform/quality/lodPlanning")>()),
  getInitialVolumeTextureBudgetBytes: () => budget.bytes,
}));

const { BrickResidencyManager } = await import("./brickResidency");

/**
 * Pool lifetime tied to visibility (OCTREE_RENDERER.md §2.5): residency makes
 * no pool for a group whose every plan is off screen, keeps one it has for
 * `OFFSCREEN_POOL_GRACE_MS`, and releases it after, or sooner for room.
 */

const ARRAYS: Record<string, { shape: number[]; chunks: number[]; dtype: string }> = {};

/** A 2D well with its own stores, so its own pool. */
const well = (id: string, stores = id): LayerState => {
  ARRAYS[`${stores}-0`] = { shape: [512, 512, 1], chunks: [256, 256, 1], dtype: "float32" };
  ARRAYS[`${stores}-1`] = { shape: [256, 256, 1], chunks: [256, 256, 1], dtype: "float32" };
  return {
    id,
    visible: true,
    affineMatrix: null,
    xAxis: "x",
    yAxis: "y",
    zAxis: null,
    intensityAxis: "c",
    fixedLOD: null,
    lens: {
      slices: [],
      axisNames: ["y", "x", "c"],
      shape: [512, 512, 1],
      dataset: {
        axisNames: ["y", "x", "c"],
        dataArrays: [
          { level: 0, scaleFactors: null, store: { id: `${stores}-0` } },
          { level: 1, scaleFactors: [2, 2, 1], store: { id: `${stores}-1` } },
        ],
      },
    },
  } as unknown as LayerState;
};

/** An empty plan, on screen (nothing to fetch yet) or measured off it. */
const plan = (offscreen: boolean): LayerNodePlan => ({
  mode: "2D",
  sliceSignature: "s",
  targetLevel: 1,
  budgetMinLevel: 1,
  decodeBytesCharged: 0,
  levelDecodeBytes: [],
  decodeFloorBytes: 0,
  decodeAllowanceBytes: 0,
  decodeBudgetBytes: 0,
  decodeBytesPlanned: 0,
  planBudgetBytes: 0,
  refineBudgetBytes: 0,
  slabZ: null,
  nodes: [],
  planBytes: 0,
  ...(offscreen ? { offscreen: true as const } : {}),
});

const setup = (layers: LayerState[]) => {
  const viewerStore = createStore(() => ({
    nodePlans: {} as Record<string, LayerNodePlan>,
    getArrayForStoreId: (storeId: string) => {
      const arr = ARRAYS[storeId];
      if (!arr) throw new Error(`unknown store ${storeId}`);
      return arr;
    },
    bumpPoolsVersion: () => {},
    bumpResidencyVersion: () => {},
    bumpAtlasEpoch: () => {},
    setSharp: () => {},
    volumeInputs: { bump: () => {} },
  })) as unknown as StoreApi<ViewerState & BrickSlice>;
  const sceneStore = createStore(() => ({ layers })) as unknown as StoreApi<SceneState>;
  const manager = new BrickResidencyManager({
    viewerStore,
    sceneStore,
    repack: {} as RepackDispatcher,
  });
  const stop = manager.start();
  /** Publish plans: `true` = off screen. */
  const publish = (offscreen: Record<string, boolean>) =>
    viewerStore.setState({
      nodePlans: Object.fromEntries(Object.entries(offscreen).map(([id, off]) => [id, plan(off)])),
    });
  const publishPlans = (nodePlans: Record<string, LayerNodePlan>) =>
    viewerStore.setState({ nodePlans });
  const teardown = () => {
    stop();
    manager.dispose();
  };
  return { manager, publish, publishPlans, teardown };
};

describe("pool lifetime follows visibility", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
    budget.bytes = 512 * 1024 * 1024;
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("makes no pool for a well that starts off screen, and one when it comes near", () => {
    const { manager, publish, teardown } = setup([well("a"), well("b")]);
    publish({ a: false, b: true });
    expect(manager.getLayerPool("a")).not.toBeNull();
    expect(manager.getLayerPool("b")).toBeNull();

    publish({ a: false, b: false });
    expect(manager.getLayerPool("b")).not.toBeNull();
    teardown();
  });

  it("keeps an off-screen pool through the grace, so a pan back finds it", () => {
    const { manager, publish, teardown } = setup([well("a")]);
    publish({ a: false });
    const pool = manager.getLayerPool("a");
    expect(pool).not.toBeNull();

    publish({ a: true });
    vi.advanceTimersByTime(OFFSCREEN_POOL_GRACE_MS / 2);
    expect(manager.getLayerPool("a")).toBe(pool);

    publish({ a: false });
    vi.advanceTimersByTime(OFFSCREEN_POOL_GRACE_MS * 2);
    expect(manager.getLayerPool("a")).toBe(pool);
    teardown();
  });

  it("releases it when the grace runs out, with no new plan to wake it", () => {
    const { manager, publish, teardown } = setup([well("a"), well("b")]);
    publish({ a: false, b: false });
    publish({ a: true, b: false });
    expect(manager.getLayerPool("a")).not.toBeNull();

    vi.advanceTimersByTime(OFFSCREEN_POOL_GRACE_MS + 100);
    expect(manager.getLayerPool("a")).toBeNull();
    expect(manager.getLayerPool("b")).not.toBeNull();
    teardown();
  });

  it("keeps a shared pool while any one member is on screen", () => {
    // Two channels of one image: same stores, one pool.
    const { manager, publish, teardown } = setup([well("c0", "img"), well("c1", "img")]);
    publish({ c0: false, c1: false });
    const pool = manager.getLayerPool("c0");
    expect(manager.getLayerPool("c1")).toBe(pool);

    publish({ c0: true, c1: false });
    vi.advanceTimersByTime(OFFSCREEN_POOL_GRACE_MS * 2);
    expect(manager.getLayerPool("c0")).toBe(pool);
    expect(manager.getLayerPool("c1")).toBe(pool);
    teardown();
  });

  it("releases the longest-off pool first when a pool in view needs the room", () => {
    const probe = setup([well("probe")]);
    probe.publish({ probe: false });
    const poolBytes = probe.manager.getLayerPool("probe")!.atlas.byteLength;
    probe.teardown();

    // A budget the viability floor accepts (coarsest + 64 slots of 256×256
    // float32), filled by n pools with half of one to spare.
    const floorBytes = 65 * 256 * 256 * 4;
    const n = Math.ceil(floorBytes / poolBytes);
    budget.bytes = n * poolBytes + poolBytes / 2;
    const ids = Array.from({ length: n + 1 }, (_, i) => `w${i}`);
    const { manager, publish, teardown } = setup(ids.map((id) => well(id)));
    const visibility = (off: string[]) =>
      Object.fromEntries(ids.map((id, i) => [id, i === n || off.includes(id)]));

    publish(visibility([])); // w0…w(n-1) in view, the device full
    publish(visibility(["w0"]));
    vi.advanceTimersByTime(OFFSCREEN_POOL_GRACE_MS / 4);
    publish(visibility(["w0", "w1"]));
    const w1 = manager.getLayerPool("w1");
    expect(w1).not.toBeNull();
    expect(manager.getLayerPool("w0")).not.toBeNull();

    // The last well comes into view: one pool must go, the one off longest.
    publish({ ...visibility(["w0", "w1"]), [`w${n}`]: false });
    expect(manager.getLayerPool("w0")).toBeNull();
    expect(manager.getLayerPool("w1")).toBe(w1);
    expect(manager.getLayerPool(`w${n}`)).not.toBeNull();
    teardown();
  });

  it("gives a grow the room of kept pools, but only a grow that can happen", () => {
    const { manager, publish, teardown } = setup([well("a"), well("b")]);
    publish({ a: false, b: false });
    publish({ a: false, b: true }); // b kept, in its grace
    manager.attachRenderer({} as never, () => {});
    const a = manager.getLayerPool("a")!;
    const layerBytes =
      a.atlas.slotGrid[0] * a.atlas.slotGrid[1] * (a.atlas.byteLength / a.atlas.capacity);
    // The device exactly full: any grow needs room.
    budget.bytes = a.atlas.byteLength + manager.getLayerPool("b")!.atlas.byteLength;

    // Less than a whole z-layer more: no grow, so b must stay.
    manager.requestAtlasGrowth(a.poolKey, a.atlas.byteLength + layerBytes - 1);
    expect(manager.getLayerPool("b")).not.toBeNull();

    // A whole z-layer more: b makes room for it.
    manager.requestAtlasGrowth(a.poolKey, a.atlas.byteLength + layerBytes);
    expect(manager.getLayerPool("b")).toBeNull();
    teardown();
  });

  it("parks a deferred well like one off screen: no pool made, one kept then released", () => {
    const { manager, publish, publishPlans, teardown } = setup([well("a"), well("b"), well("c")]);
    const deferred = { ...plan(false), deferred: true as const };
    publishPlans({ a: plan(false), c: deferred });
    expect(manager.getLayerPool("c")).toBeNull();

    publish({ a: false, b: false, c: false });
    const b = manager.getLayerPool("b");
    publishPlans({ a: plan(false), b: deferred, c: deferred }); // b lost admission
    expect(manager.getLayerPool("b")).toBe(b);
    vi.advanceTimersByTime(OFFSCREEN_POOL_GRACE_MS + 100);
    expect(manager.getLayerPool("b")).toBeNull();
    expect(manager.getLayerPool("a")).not.toBeNull();
    teardown();
  });

  it("leaves no timer behind on dispose", () => {
    const { publish, teardown } = setup([well("a")]);
    publish({ a: false });
    publish({ a: true });
    teardown();
    expect(vi.getTimerCount()).toBe(0);
  });
});
