import { describe, expect, it, vi } from "vitest";

const stopVisibility = vi.fn();
const stopNodePlans = vi.fn();
const stopMergeGroups = vi.fn();
const startVisibilityTracking = vi.fn((_stores: unknown) => stopVisibility);
const startNodePlanTracking = vi.fn((_stores: unknown) => stopNodePlans);
const startMergeGroupTracking = vi.fn((_stores: unknown) => stopMergeGroups);
vi.mock("../platform/visibility/visibilityTracker", () => ({
  startVisibilityTracking: (stores: unknown) => startVisibilityTracking(stores),
}));
vi.mock("../features/bricks/residency/nodePlanTracker", () => ({
  startNodePlanTracking: (stores: unknown) => startNodePlanTracking(stores),
}));
vi.mock("../features/bricks/residency/mergeGroupTracker", () => ({
  startMergeGroupTracking: (stores: unknown) => startMergeGroupTracking(stores),
}));

import { startSceneTrackers } from "./sceneTrackers";

describe("startSceneTrackers", () => {
  it("starts visibility, brick planning and merge grouping on the scope's stores, and stops them", () => {
    const scope = { viewStore: {}, viewerStore: {}, sceneStore: {}, modeStore: {} } as unknown as Parameters<
      typeof startSceneTrackers
    >[0];
    const stop = startSceneTrackers(scope);
    expect(startVisibilityTracking).toHaveBeenCalledWith({
      viewStore: scope.viewStore,
      viewerStore: scope.viewerStore,
      sceneStore: scope.sceneStore,
    });
    expect(startNodePlanTracking).toHaveBeenCalledWith({
      viewerStore: scope.viewerStore,
      sceneStore: scope.sceneStore,
      viewStore: scope.viewStore,
      modeStore: scope.modeStore,
    });
    expect(startMergeGroupTracking).toHaveBeenCalledWith({
      viewerStore: scope.viewerStore,
      sceneStore: scope.sceneStore,
    });
    stop();
    expect(stopVisibility).toHaveBeenCalledOnce();
    expect(stopNodePlans).toHaveBeenCalledOnce();
    expect(stopMergeGroups).toHaveBeenCalledOnce();
  });
});
