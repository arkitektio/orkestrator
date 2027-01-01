/**
 * The part of the host API that CONTROLS a scene from outside it: a layer's
 * contrast, and the drawing tool in the user's hand. Re-exported by
 * `sceneHost.ts`, whose rules it keeps: called under a `SceneHostGuard`, plain
 * data out, nothing written to the server.
 */
import { useCallback, useEffect, useId, useRef } from "react";

import { isAnnotateToolAvailable } from "./features/annotations/modeCompat";
import { useRoiDrawingStoreApi, type DrawingTool } from "./features/annotations/roiDrawingStore";
import { useLayerPool } from "./features/bricks/store/brickSlice";
import { drawnPayload, type SceneAnnotationPayload } from "./platform/events/eventPayloads";
import { useSceneEventsApi } from "./platform/events/sceneEvents";
import { getLayerDtypeRange } from "./platform/layerui/contrast-utils";
import { layerHistogram } from "./platform/layerui/layerReads";
import { useModeStore, useModeStoreApi } from "./platform/stores/modeStore";
import { useSceneStore, useSceneStoreApi } from "./platform/stores/sceneStore";
import { useViewStoreApi } from "./platform/stores/viewStore";

export type { DrawingTool };

export type LayerContrast = {
  /** The window drawn now, in the data's own values. */
  low: number;
  high: number;
  /** What the data spans: the ends of a slider. */
  min: number;
  max: number;
  set: (low: number, high: number) => void;
};

/**
 * The contrast window of an intensity or RGB layer (one window over its three
 * planes), for the session, as dragging it in the layer's card before a Save.
 * Null for a layer that has none of its own: a mask, a surface, a phasor.
 */
export const useLayerContrast = (layerId: string): LayerContrast | null => {
  const api = useSceneStoreApi();
  const viewApi = useViewStoreApi();
  const layer = useSceneStore((state) => state.layers.find((entry) => entry.id === layerId) ?? null);
  const pool = useLayerPool(layerId);

  const set = useCallback(
    (low: number, high: number) => {
      const state = api.getState();
      const current = state.layers.find((entry) => entry.id === layerId);
      if (!current) return;
      // Coarse while dragging, sharp on release (`viewStore`).
      viewApi.getState().markInteraction();
      const channels = current.channels.map((channel) => ({
        ...channel,
        transfer: { ...channel.transfer, climMin: low, climMax: high },
      }));
      state.updateLayer({ ...current, channels, sources: channels, climMin: low, climMax: high });
    },
    [api, viewApi, layerId],
  );

  const window = layer?.channels[0]?.transfer;
  if (!layer || !window || (layer.__typename !== "IntensityLayer" && layer.__typename !== "RgbLayer")) return null;

  const measured = layerHistogram(layer);
  const [min, max] =
    measured?.min != null && measured.max != null && measured.max > measured.min
      ? [measured.min, measured.max]
      : pool?.autoRange && pool.autoRangeInitialized
        ? [pool.minValue, pool.maxValue]
        : getLayerDtypeRange(layer);
  const low = window.climMin ?? min;
  const high = window.climMax ?? max;
  return { low, high, min: Math.min(min, low), max: Math.max(max, high), set };
};

/**
 * Put a drawing tool in the user's hand while `active`, and hear of the shapes
 * drawn with it; the mode and tool from before come back afterwards. Taken up
 * once: a user who picks another tool in the scene keeps it.
 *
 * `available` is false while the view cannot draw this shape (a sphere needs
 * 3D); the tool is taken up when it can.
 */
export const useDrawingTool = (
  tool: DrawingTool,
  active: boolean,
  onDraw?: (payload: SceneAnnotationPayload) => void,
): { available: boolean } => {
  const modeApi = useModeStoreApi();
  const roiApi = useRoiDrawingStoreApi();
  const events = useSceneEventsApi();
  const available = useModeStore((state) => isAnnotateToolAvailable(tool, { displayMode: state.displayMode }));
  const armed = active && available;
  const draw = useRef(onDraw);
  useEffect(() => {
    draw.current = onDraw;
  });

  const holder = useId();
  useEffect(() => {
    if (!armed) return undefined;
    const mode = modeApi.getState().interactionMode;
    const before = roiApi.getState().activeTool;
    roiApi.getState().setActiveTool(tool, holder);
    modeApi.getState().setInteractionMode("ANNOTATE");
    return () => {
      // Only what is still ours: whoever changed it meanwhile keeps it.
      if (roiApi.getState().toolHeldFor !== holder) return;
      roiApi.getState().setActiveTool(before, null);
      if (modeApi.getState().interactionMode === "ANNOTATE") modeApi.getState().setInteractionMode(mode);
    };
  }, [armed, tool, holder, modeApi, roiApi]);

  // Told once saved, the tool perhaps put away by then.
  useEffect(
    () =>
      events.subscribeDrawn((event) => {
        if (event.heldFor === holder) draw.current?.(drawnPayload(event));
      }),
    [events, holder],
  );

  return { available };
};
