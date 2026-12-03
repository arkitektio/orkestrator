import type { SliceGet, SliceSet } from "./sliceTypes";
import { applyFitToCamera, fitCameraToObject } from "@/core/data/scene/camera/cameraFit";
import { computeSceneWorldBox } from "../../camera/sceneFit";
import type { LayerState } from "../../model/layerModel";
import * as THREE from "three";
import type { CanvasContext, LayerViewRange, TrackableObject, ViewSnapshot } from "../viewerStore";
/**
 * The camera-derived view: what is trackable, what is visible, the ranges
 * and the snapshot they were computed from, and the canvas handle.
 */
export interface ViewSlice {
  // We store the actual refs to perform math on them in the loop
  trackables: Set<TrackableObject>

  register: (ref: TrackableObject) => void
  unregister: (ref: TrackableObject) => void
  // We store strings (names/IDs) for the React UI to consume
  visibleLayers: string[]
  setVisible: (visibleSet: Set<string>) => void
  // Visible image-coordinate ranges per layer
  layerViewRanges: Record<string, LayerViewRange>
  /** See `ViewSnapshot`: the view the ranges above were computed from. Null
   * until the first visibility recompute. */
  viewSnapshot: ViewSnapshot | null
  /** Layers measured OFF screen (`SceneVisibilityResult.offscreenIds`). A
   * layer in neither this nor `layerViewRanges` is not measured yet. */
  offscreenLayers: string[]
  /** `snapshot` is optional so range-only callers (tests, tools) keep
   * working; `visibilityTracker` — the production writer — always passes it,
   * and `offscreen`, in the same atomic write as the ranges. */
  setLayerViewRanges: (
    ranges: Record<string, LayerViewRange>,
    snapshot?: ViewSnapshot,
    offscreen?: Set<string>,
  ) => void
  frustumNear: number;
  frustumFar: number;
  canvas: CanvasContext | null;
  /** Null on the canvas's unmount: the context closes over R3F's root store
   *  (renderer, scene graph, controls), which must not outlive the canvas. */
  registerCanvas: (ctx: CanvasContext | null) => void;
  /**
   * Renders the current scene to an offscreen target and returns a PNG Blob.
   * Null until an in-Canvas component (SceneScreenshot) registers it; the
   * registered fn resolves to null if the capture itself fails. Registered from
   * inside <Canvas> because the renderer/scene live in R3F world, not the store.
   */
  captureScreenshot: (() => Promise<Blob | null>) | null;
  registerCapture: (fn: (() => Promise<Blob | null>) | null) => void;
  /**
   * Has the brick pipeline finished streaming everything the current view
   * asked for — i.e. is the picture on screen the FINAL one, not a blurry
   * half-streamed pyramid?
   *
   * Tri-state on purpose:
   * - `null`  — no volumetric work has been observed at all. A mesh-only or
   *   sparse-only scene sits here forever, so a consumer that waits for `true`
   *   would wait forever; `null` says "there is nothing to wait for", not
   *   "not ready yet".
   * - `false` — the pipeline is streaming. The image WILL still change.
   * - `true`  — the pipeline drained. This is the settled picture.
   *
   * Written by `BrickResidencyManager` at the two edges where it already
   * opens and closes its time-to-sharp clock, so this costs no new bookkeeping.
   */
  sharp: boolean | null;
  setSharp: (sharp: boolean | null) => void;
  /** Fit the camera so that the given layer fills the viewport */
  /**
   * Frame a layer. Its mounted object when it has one; else, given `layer`,
   * its box from metadata (a well off screen has no pool, so nothing mounted).
   */
  fitToLayer: (layerId: string, layer?: LayerState) => void;
  worldUnitsPerPixel: number;
  setWorldUnitsPerPixel: (v: number) => void;
}

export const createViewSlice = (
  set: SliceSet<ViewSlice>,
  get: SliceGet<ViewSlice>,
): ViewSlice => ({
  trackables: new Set(),
  register: (ref) => set((state) => ({
    trackables: new Set(state.trackables).add(ref),
  })),
  unregister: (ref) => set((state) => {
    const trackables = new Set(state.trackables);
    trackables.delete(ref);
    return { trackables };
  }),
  visibleLayers: [],
  setVisible: (visibleSet) => set({ visibleLayers: Array.from(visibleSet) }),
  layerViewRanges: {},
  viewSnapshot: null,
  offscreenLayers: [],
  setLayerViewRanges: (ranges, snapshot, offscreen) =>
    set({
      layerViewRanges: ranges,
      ...(snapshot ? { viewSnapshot: snapshot } : {}),
      ...(offscreen ? { offscreenLayers: Array.from(offscreen) } : {}),
    }),
  frustumNear: 0.1,
  frustumFar: 100000,
  canvas: null,
  registerCanvas: (ctx) => set({ canvas: ctx }),
  captureScreenshot: null,
  registerCapture: (fn) => set({ captureScreenshot: fn }),
  sharp: null,
  setSharp: (sharp) => set({ sharp }),
  fitToLayer: (layerId, layer) => {
    const { trackables, canvas } = get();

    if (!canvas) throw new Error("Canvas context is not registered in viewer store");

    // Find the trackable matching this layer
    let target: THREE.Object3D | undefined;
    for (const t of trackables) {
      if (t.kind === "layer" && t.id === layerId && t.ref.current) {
        target = t.ref.current;
        break;
      }
    }
    if (target) {
      fitCameraToObject(target, canvas);
      return;
    }
    const box = layer ? computeSceneWorldBox([layer]) : null;
    if (!box) throw new Error(`Target for layer ${layerId} not found`);
    applyFitToCamera(box, canvas);
  },
  worldUnitsPerPixel: 1,
  setWorldUnitsPerPixel: (v) => set({ worldUnitsPerPixel: v }),
});
