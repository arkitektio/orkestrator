import { describe, expect, it, vi } from "vitest";

const stopVisibility = vi.fn();
const stopNodePlans = vi.fn();
const startVisibilityTracking = vi.fn((_stores: unknown) => stopVisibility);
const startNodePlanTracking = vi.fn((_stores: unknown) => stopNodePlans);
vi.mock("../platform/visibility/visibilityTracker", () => ({
  startVisibilityTracking: (stores: unknown) => startVisibilityTracking(stores),
}));
vi.mock("../features/bricks/residency/nodePlanTracker", () => ({
  startNodePlanTracking: (stores: unknown) => startNodePlanTracking(stores),
}));

import { startSceneTrackers } from "./sceneTrackers";

describe("startSceneTrackers", () => {
  it("starts visibility and brick planning on the scope's stores, and stops both", () => {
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
    stop();
    expect(stopVisibility).toHaveBeenCalledOnce();
    expect(stopNodePlans).toHaveBeenCalledOnce();
  });
});
