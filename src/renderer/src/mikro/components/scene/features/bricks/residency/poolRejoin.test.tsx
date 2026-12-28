// @vitest-environment jsdom
import { useEffect } from "react";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { useStore } from "zustand";
import { createStore, type StoreApi } from "zustand/vanilla";

import type { LayerState } from "../../../platform/model/layerModel";
import { buildSliceSignature } from "../../../platform/model/sliceSignature";
import type { SceneState } from "../../../platform/stores/sceneStore";
import { createViewerStore, ViewerStoreContext, type ViewerState } from "../../../platform/stores/viewerStore";
import type { LayerNodePlan } from "../octree/nodePlanning";
import { createBrickSlice, useBrickStore, useLayerPool, type BrickSlice } from "../store/brickSlice";
import { BrickResidencyManager } from "./brickResidency";
import { startMergeGroupTracking } from "./mergeGroupTracker";

/**
 * A channel hidden and shown again while a sibling over the same dataset stays
 * on. The sibling keeps the pool alive, so the returning channel JOINS a pool:
 * nothing is created, and that used to be announced to nobody. The channel
 * stayed blank until something unrelated re-rendered it.
 *
 * The real manager, store and hooks, with the reconcile deferred as in the app
 * (it lands after the render that the new plan caused).
 */

const channel = (index: number, visible = true): LayerState =>
  ({
    __typename: "IntensityLayer",
    id: `c${index}`,
    visible,
    affineMatrix: null,
    xAxis: "x",
    yAxis: "y",
    zAxis: "z",
    intensityAxis: "c",
    fixedLOD: null,
    channels: [{ type: "channel", intensityIndex: index }],
    phasors: [],
    lens: {
      slices: [],
      axisNames: ["c", "z", "y", "x"],
      shape: [3, 32, 64, 64],
      activeAnchors: [],
      dataset: {
        axisNames: ["c", "z", "y", "x"],
        dataArrays: [{ level: 0, scaleFactors: null, store: { id: "store-0" } }],
      },
    },
  }) as unknown as LayerState;

const ARRAY = { shape: [3, 32, 64, 64], chunks: [1, 32, 64, 64], dtype: "uint8" };

const planOf = (layer: LayerState) =>
  // No nodes: this is about who shares the pool, not what is fetched into it.
  ({ mode: "3D", targetLevel: 0, nodes: [], sliceSignature: buildSliceSignature(layer) }) as unknown as LayerNodePlan;

const setup = () => {
  const layers = [channel(0), channel(1), channel(2)];
  const sceneStore = createStore(() => ({ layers })) as unknown as StoreApi<SceneState>;
  const viewerStore = createViewerStore(new Map([["store-0", ARRAY as never]]), [
    createBrickSlice,
  ]) as unknown as StoreApi<ViewerState & BrickSlice>;

  let pending: (() => void) | null = null;
  const manager = new BrickResidencyManager({
    viewerStore,
    sceneStore,
    repack: {} as never,
    deferReconcile: (run) => {
      pending = run;
      return () => {
        pending = null;
      };
    },
  });
  const stopManager = manager.start();
  viewerStore.getState().registerBrickSystem(manager);
  const stopGroups = startMergeGroupTracking({ viewerStore, sceneStore });

  /** The replan (its own task, so React renders after it), then the reconcile. */
  const settle = () => {
    act(() => {
      const shown = sceneStore.getState().layers.filter((layer) => layer.visible !== false);
      viewerStore.getState().setNodePlans(Object.fromEntries(shown.map((layer) => [layer.id, planOf(layer)])));
    });
    act(() => {
      const run = pending;
      pending = null;
      run?.();
    });
  };
  const show = (index: number, visible: boolean) =>
    act(() =>
      sceneStore.setState({
        layers: sceneStore.getState().layers.map((layer, i) => (i === index ? { ...layer, visible } : layer)),
      }),
    );

  /**
   * What each channel last rendered with. Only the shown ones are mounted, as
   * `LayerRenderer` does it, and the pool is read by a component that hears
   * nothing else but its own plan: a second subscription would re-render it
   * and hide a missed one.
   */
  const pools: Record<string, boolean> = {};
  const groups: Record<string, string> = {};
  const PoolProbe = ({ layerId }: { layerId: string }) => {
    useBrickStore((s) => s.nodePlans[layerId]?.targetLevel);
    pools[layerId] = useLayerPool(layerId) !== null;
    useEffect(
      () => () => {
        delete pools[layerId];
      },
      [layerId],
    );
    return null;
  };
  const GroupProbe = ({ layerId }: { layerId: string }) => {
    const group = useBrickStore((s) => s.mergeGroups[layerId]);
    groups[layerId] = group ? `${group.primaryId}:${group.memberIds.join("+")}` : "";
    return null;
  };
  const Shown = () =>
    useStore(sceneStore, (s) => s.layers)
      .filter((layer) => layer.visible !== false)
      .map((layer) => <PoolProbe key={layer.id} layerId={layer.id} />);
  render(
    <ViewerStoreContext.Provider value={viewerStore as never}>
      <Shown />
      {layers.map((layer) => (
        <GroupProbe key={layer.id} layerId={layer.id} />
      ))}
    </ViewerStoreContext.Provider>,
  );
  settle();

  return {
    manager,
    viewerStore,
    sceneStore,
    settle,
    show,
    pools,
    groups,
    stop: () => {
      stopGroups();
      stopManager();
      manager.dispose();
    },
  };
};

afterEach(cleanup);

const ALL_POOLED = { c0: true, c1: true, c2: true };
const ONE_GROUP = { c0: "c0:c0+c1+c2", c1: "c0:c0+c1+c2", c2: "c0:c0+c1+c2" };

describe("a channel returning to a pool its siblings kept alive", () => {
  it.each([0, 1, 2])("channel %i gets its pool back, and the primary learns of it", (index) => {
    const t = setup();
    expect(t.pools).toEqual(ALL_POOLED);
    expect(t.groups).toEqual(ONE_GROUP);
    const pool = t.manager.getLayerPool("c0");

    t.show(index, false);
    // Still compiled into the merged pass, before and after it left the pool:
    // the toggle is a uniform, and the group must not move for it.
    const { mergeGroups } = t.viewerStore.getState();
    expect(t.groups).toEqual(ONE_GROUP);
    t.settle();
    expect(t.viewerStore.getState().layerPools[`c${index}`]).toBeUndefined();
    expect(t.viewerStore.getState().mergeGroups).toBe(mergeGroups);

    t.show(index, true);
    expect(t.viewerStore.getState().mergeGroups).toBe(mergeGroups);
    t.settle();
    // The same pool throughout: this is the join, not a re-creation.
    expect(t.manager.getLayerPool(`c${index}`)).toBe(pool);
    expect(t.pools).toEqual(ALL_POOLED);
    expect(t.groups).toEqual(ONE_GROUP);
    t.stop();
  });

  it("several return at once, as when a solo ends", () => {
    const t = setup();
    t.show(1, false);
    t.show(2, false);
    t.settle();
    t.show(1, true);
    t.show(2, true);
    t.settle();
    expect(t.pools).toEqual(ALL_POOLED);
    expect(t.groups).toEqual(ONE_GROUP);
    t.stop();
  });

  it("lets a hidden channel go once it would read other data", () => {
    const t = setup();
    t.show(1, false);
    t.settle();
    act(() =>
      t.sceneStore.setState({
        layers: t.sceneStore
          .getState()
          .layers.map((layer, i) => (i === 1 ? { ...layer, lens: { ...layer.lens } } : layer)),
      }),
    );
    expect(t.groups.c0).toBe("c0:c0+c2");
    t.stop();
  });

  it("draws no group once every member is hidden", () => {
    const t = setup();
    for (const index of [0, 1, 2]) t.show(index, false);
    expect(t.viewerStore.getState().mergeGroups).toEqual({});
    t.stop();
  });

  it("publishes nothing when a replan moves no membership", () => {
    const t = setup();
    const { layerPools, mergeGroups } = t.viewerStore.getState();
    t.settle();
    expect(t.viewerStore.getState().layerPools).toBe(layerPools);
    expect(t.viewerStore.getState().mergeGroups).toBe(mergeGroups);
    t.stop();
  });

  it("regroups nothing for a contrast drag", () => {
    const t = setup();
    const { mergeGroups } = t.viewerStore.getState();
    act(() =>
      t.sceneStore.setState({
        layers: t.sceneStore.getState().layers.map((layer) => ({ ...layer, climMax: 7 })),
      }),
    );
    expect(t.viewerStore.getState().mergeGroups).toBe(mergeGroups);
    t.stop();
  });

  it("lets go of every pool when the manager is disposed", () => {
    const t = setup();
    act(() => t.stop());
    expect(t.viewerStore.getState().layerPools).toEqual({});
    expect(t.pools.c0).toBe(false);
  });
});
