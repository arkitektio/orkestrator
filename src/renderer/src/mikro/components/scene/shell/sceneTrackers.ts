import type { StoreApi } from "zustand/vanilla";
import { startMergeGroupTracking } from "../features/bricks/residency/mergeGroupTracker";
import { startNodePlanTracking } from "../features/bricks/residency/nodePlanTracker";
import type { BrickSlice } from "../features/bricks/store/brickSlice";
import type { ViewerState } from "../platform/stores/viewerStore";
import { startVisibilityTracking } from "../platform/visibility/visibilityTracker";
import type { SceneScope } from "./sceneScopeBuild";

/**
 * Bring a scope's stores to life: the visibility tracker (camera → per-layer
 * visible voxel ranges), the octree node-plan tracker (ranges + camera + mode →
 * per-layer brick plans) and the merge-group tracker (pools + plans + layers →
 * who draws which volume pass). Returns the stop.
 *
 * They need the stores and nothing else (no canvas, no DOM), so they live with
 * the scope: `SceneProvider` starts them once a scope is ready and stops them
 * when it is replaced or the provider goes. Every host under `Scene.Provider`
 * plans; none has to remember to. (A host that once forgot — a stage mounting
 * a scene — planned nothing, fetched nothing and drew nothing, without a word.)
 *
 * Start order is not load-bearing: the planner reads its camera from the
 * `viewSnapshot` the visibility tracker publishes atomically with the ranges.
 */
export const startSceneTrackers = (
  scope: Pick<SceneScope, "viewStore" | "viewerStore" | "sceneStore" | "modeStore">,
): (() => void) => {
  const { viewStore, viewerStore, sceneStore, modeStore } = scope;
  // The scope composes the brick slice into its viewer store (`sceneScopeBuild`,
  // asserted by viewerStoreComposition.test.ts); this only re-types it, as
  // `makeViewerSliceHooks` does for the hooks.
  const withBricks = viewerStore as unknown as StoreApi<ViewerState & BrickSlice>;
  const stopVisibility = startVisibilityTracking({ viewStore, viewerStore, sceneStore });
  const stopNodePlans = startNodePlanTracking({ viewerStore: withBricks, sceneStore, viewStore, modeStore });
  const stopMergeGroups = startMergeGroupTracking({ viewerStore: withBricks, sceneStore });
  return () => {
    stopVisibility();
    stopNodePlans();
    stopMergeGroups();
  };
};
