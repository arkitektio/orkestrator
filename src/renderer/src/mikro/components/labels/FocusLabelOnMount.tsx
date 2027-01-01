import { useEffect, useState } from "react";
import { describeError } from "@/core/notify";
import { isLabelLayerState, type LayerState } from "../scene/platform/model/layerModel";
import { regionParentOf } from "../scene/platform/model/regionCopies";
import { selectionsFor } from "../scene/platform/model/worldSelections";
import { SceneGuard } from "../scene/platform/stores/sceneScope";
import { useSceneStore } from "../scene/platform/stores/sceneStore";
import { useViewerStoreApi, type ViewerState } from "../scene/platform/stores/viewerStore";
import type { LabelBox } from "./labelBox";
import { findLabelBox, labelPins } from "./labelObjects";
import { useLabelDeps, useZoomToBox } from "./useLabelObjects";

type Props = { mask: string; label: number };

/**
 * Opens a mask's scene zoomed in on one label (`labelObjects.ts` finds its box). Fits once; the
 * camera is the user's afterwards. Drop it anywhere under `Scene.Provider`: it renders only its
 * status chip.
 */
export const FocusLabelOnMount = (props: Props) => (
  <SceneGuard fallback={<Status>Label {props.label}: zooms in once a scene of this mask is open</Status>}>
    <FocusBody {...props} />
  </SceneGuard>
);

const Status = ({ children, warn }: { children: React.ReactNode; warn?: boolean }) => (
  <div
    className={`dark pointer-events-none absolute bottom-3 left-3 z-40 max-w-[50%] rounded-md px-2 py-1 text-xs ${
      warn ? "bg-amber-900/80 text-amber-100" : "bg-black/60 text-foreground"
    }`}
  >
    {children}
  </div>
);

const canvasReady = (state: ViewerState) => state.canvas !== null && state.canvas.controls !== null;

/** The parent layer drawing the mask, a label layer before any other. */
const maskLayer = (layers: readonly LayerState[], mask: string) => {
  const drawing = layers.filter((layer) => layer.lens.dataset?.id === mask && regionParentOf(layer.id) === null);
  return drawing.find(isLabelLayerState) ?? drawing[0];
};

const FocusBody = ({ mask, label }: Props) => {
  const deps = useLabelDeps();
  const layer = useSceneStore((state) => maskLayer(state.layers, mask));
  const layerId = layer?.id ?? null;
  const viewerApi = useViewerStoreApi();
  const zoomToBox = useZoomToBox();
  /** `undefined`: still looking. */
  const [box, setBox] = useState<LabelBox | null>();
  const [error, setError] = useState<unknown>();

  // Once per layer: a re-derived layer object must neither read again nor yank the camera back.
  useEffect(() => {
    if (!deps || !layer) return;
    let alive = true;
    findLabelBox(deps, layer, labelPins(layer, selectionsFor(viewerApi.getState(), layer.id)), label).then(
      (found) => alive && setBox(found),
      (reason: unknown) => alive && setError(reason),
    );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deps, layerId, label, viewerApi]);

  useEffect(() => {
    if (!box || !layer) return;
    let frame = 0;
    // After `InitialCameraFit`, which frames the whole scene in the commit installing the controls.
    const focus = () => {
      frame = requestAnimationFrame(() => zoomToBox(box, layer));
    };
    let unsubscribe = () => {};
    if (canvasReady(viewerApi.getState())) focus();
    else
      unsubscribe = viewerApi.subscribe((state) => {
        if (!canvasReady(state)) return;
        unsubscribe();
        focus();
      });
    return () => {
      cancelAnimationFrame(frame);
      unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layerId, box, viewerApi, zoomToBox]);

  if (error) return <Status warn>{`Label ${label}: ${describeError(error).message}`}</Status>;
  if (box === null) return <Status warn>{`Label ${label} was not found in this mask.`}</Status>;
  return <Status>{box ? `Label ${label}` : `Finding label ${label}…`}</Status>;
};
