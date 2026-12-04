import type { SliceSet } from "./sliceTypes";
import { createVolumeInputsTracker } from "../../gpu/volumeCompositor";
import type { VolumeCompositorReport, VolumeInputsTracker } from "../../gpu/volumeCompositor";
import type { RenderBudgetInfo } from "../viewerStore";
/**
 * Render-cost budgeting and the non-reactive volume-invalidation trackers.
 * Shared by bricks, labels and volume, so it stays platform.
 */
export interface BudgetSlice {
  /** Null while every layer fits the render-cost budget. */
  renderBudget: RenderBudgetInfo | null;
  setRenderBudget: (info: RenderBudgetInfo | null) => void;
  /** NON-REACTIVE bump tracker for "the volume image changed" edges the
   * VolumeCompositor's cache key cannot derive from store counters (uniform
   * writes: ray/step/channel/label uniforms, label LUT). A plain mutable
   * object like `brickSystem` — components call `volumeInputs.bump(reason)`
   * alongside their existing `invalidate()`; the compositor reads
   * `version`/`lastReason` imperatively per frame. Never subscribe to it. */
  volumeInputs: VolumeInputsTracker;
  /** Debug-report hook registered by the VolumeCompositor (DebugPanel). */
  volumeCompositorReport: (() => VolumeCompositorReport) | null;
  registerVolumeCompositor: (report: (() => VolumeCompositorReport) | null) => void;
  /**
   * This scope's fraction of the device's brick-atlas budget (1 = all of it).
   * A scene drawn alone takes everything; the panels of a quad view are four
   * renderers on one card and take a share each (`shell/quad`), or together
   * they would allocate four budgets. The planner and the atlas allocator
   * both read it (`scopeVolumeBudgetBytes`), so a plan always fits its pool.
   * A change REBUILDS the scope's pools (`BrickResidencyManager`'s
   * `rebuildPoolsForBudget`): atlases are sized once, so without that a pool
   * made under a smaller share would hold the scope at that share after it
   * grows back.
   */
  gpuBudgetShare: number;
  setGpuBudgetShare: (share: number) => void;
}

export const createBudgetSlice = (
  set: SliceSet<BudgetSlice>,
): BudgetSlice => ({
  renderBudget: null,
  setRenderBudget: (info) => set({ renderBudget: info }),
  volumeInputs: createVolumeInputsTracker(),
  volumeCompositorReport: null,
  registerVolumeCompositor: (report) => set({ volumeCompositorReport: report }),
  gpuBudgetShare: 1,
  setGpuBudgetShare: (share) => set({ gpuBudgetShare: Math.min(1, Math.max(0.05, share)) }),
});
