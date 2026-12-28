import { makeViewerSliceHooks, type ViewerSliceOf } from "../../../platform/stores/viewerStore";
import type { MergeGroup } from "../gpu/volumeMergeGroups";
import type { LayerNodePlan } from "../octree/nodePlanning";
import type { BrickResidencyManager, LayerBrickPool } from "../residency/brickResidency";
import type { LayerPools } from "../residency/layerPools";

/** Why a layer cannot be planned/rendered in the current display mode: its
 * coarsest pyramid level's pinned atlas floor exceeds the GPU budget (a layer
 * without a multiscale pyramid — see OCTREE_RENDERER.md P18). */
export interface UnplannableLayerInfo {
  mode: "2D" | "3D";
  floorBytes: number;
  capBytes: number;
}

/**
 * The brick engine's slice of the viewer store.
 *
 * Lives here rather than in `platform/stores` because these members name brick
 * types — `LayerNodePlan`, `BrickResidencyManager` — and `platform/` may not
 * import a feature. It is still the SAME store and the same `set`: slices
 * compose, they do not split, so nothing about write atomicity or subscription
 * cadence changes. `SceneProvider` registers it.
 *
 * Read it through `useBrickStore` / `useBrickStoreApi` below, not
 * `useViewerStore` — the hook name is what tells the next reader which module
 * owns the field.
 */
export interface BrickSlice {
  /* Brick- and mesh-owned members, still declared here until they move into
   * the features that own them (that is what removes the last
   * `platform -> features` type imports). */
  /** Declarative per-layer octree node plans, written by the node-plan tracker. */
  nodePlans: Record<string, LayerNodePlan>;
  setNodePlans: (plans: Record<string, LayerNodePlan>) => void;
  /** Bumped by the brick residency manager whenever bricks become resident.
   * STREAMING-progress cadence — only debug consumers (DebugPanel,
   * BrickResidencyOverlay) may subscribe; layer components must use
   * `poolsVersion` instead (P17). Deliberately NOT a node-plan replan trigger. */
  residencyVersion: number;
  bumpResidencyVersion: () => void;
  /**
   * Which pool each layer draws from, and who shares it (`residency/layerPools.ts`).
   * Written by the residency manager when a reconcile changes it. Read it with
   * `useLayerPool`, never `brickSystem.getLayerPool` during render: that read
   * is not a subscription.
   */
  layerPools: LayerPools<LayerBrickPool>;
  setLayerPools: (pools: LayerPools<LayerBrickPool>) => void;
  /** Each merged volume pass, under every member's id (`residency/mergeGroupTracker.ts`). */
  mergeGroups: Readonly<Record<string, MergeGroup>>;
  setMergeGroups: (groups: Readonly<Record<string, MergeGroup>>) => void;
  /** Bumped when something INSIDE a pool record moved that its identity does
   * not show (a value range, a pool retargeted in place), and on create and
   * dispose. Membership is not its business: that is `layerPools`. */
  poolsVersion: number;
  bumpPoolsVersion: () => void;
  /** Handle to the brick residency manager (owned by BrickSystemProvider). */
  brickSystem: BrickResidencyManager | null;
  registerBrickSystem: (manager: BrickResidencyManager | null) => void;
  /** Layers refused by the pool-viability guard for the CURRENT display mode
   * (empty when all layers are plannable). Written by nodePlanTracker /
   * brickResidency; read by the layer panel badge and DebugPanel. */
  unplannableLayers: Record<string, UnplannableLayerInfo>;
  setUnplannableLayers: (layers: Record<string, UnplannableLayerInfo>) => void;

  lodBias: number;
  setLodBias: (bias: number) => void;
}

export const createBrickSlice: ViewerSliceOf<BrickSlice> = (set) => ({
  nodePlans: {},
  setNodePlans: (plans) => set({ nodePlans: plans }),
  residencyVersion: 0,
  bumpResidencyVersion: () => set((state) => ({ residencyVersion: state.residencyVersion + 1 })),
  layerPools: {},
  setLayerPools: (pools) => set({ layerPools: pools }),
  mergeGroups: {},
  setMergeGroups: (groups) => set({ mergeGroups: groups }),
  poolsVersion: 0,
  bumpPoolsVersion: () => set((state) => ({ poolsVersion: state.poolsVersion + 1 })),
  brickSystem: null,
  registerBrickSystem: (manager) => set({ brickSystem: manager }),
  unplannableLayers: {},
  setUnplannableLayers: (layers) => set({ unplannableLayers: layers }),
  lodBias: 1,
  setLodBias: (bias) => set({ lodBias: bias }),
});

export const { useSlice: useBrickStore, useSliceApi: useBrickStoreApi } =
  makeViewerSliceHooks<BrickSlice>();

/**
 * The hidden layers that must stay MOUNTED in 3D: each still carries the
 * merged pass its shown siblings are drawn by (`MergeGroup.primaryId`), and
 * unmounting it would throw the compiled material away. Memoized on the
 * published table, since a selector over it runs on every store write.
 */
const primariesCache = new WeakMap<BrickSlice["mergeGroups"], string>();
export const mergePrimariesKey = (groups: BrickSlice["mergeGroups"]): string => {
  let key = primariesCache.get(groups);
  if (key === undefined) {
    key = [...new Set(Object.values(groups).map((group) => group.primaryId))].join("|");
    primariesCache.set(groups, key);
  }
  return key;
};

/**
 * The pool a layer draws from, or null. Re-renders when the layer joins,
 * leaves or changes pool, and when the record itself moves (`poolsVersion`:
 * a pool is mutable, and its value ranges are read during render).
 */
export const useLayerPool = (layerId: string): LayerBrickPool | null => {
  useBrickStore((s) => s.poolsVersion);
  return useBrickStore((s) => s.layerPools[layerId]?.pool ?? null);
};
