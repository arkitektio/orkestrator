import { useCallback, useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { useDatalayerEndpoint } from "@/core/connection/arkitekt/host";
import { applyFitToCamera, padDegenerateAxes } from "@/core/data/scene/camera/cameraFit";
import { useMikro } from "@/mikro/api/funcs";
import type { LayerState } from "../scene/platform/model/layerModel";
import { selectionsFor } from "../scene/platform/model/worldSelections";
import { useModeStoreApi } from "../scene/platform/stores/modeStore";
import { useViewerStore, useViewerStoreApi } from "../scene/platform/stores/viewerStore";
import { labelTarget, type LabelBox } from "./labelBox";
import { findLabelBox, labelBackground, labelPins, loadLabelObjects, type LabelDeps } from "./labelObjects";
import type { LabelScan } from "./labelScan";

export const useLabelDeps = (): LabelDeps | null => {
  const client = useMikro();
  const datalayer = useDatalayerEndpoint();
  return useMemo(() => (client && datalayer ? { client, datalayer } : null), [client, datalayer]);
};

/** The objects of the mask `layer` draws, at the time point it shows. */
export const useLabelObjects = (layer: LayerState): { scan: LabelScan | null; error: unknown } => {
  const deps = useLabelDeps();
  const pinned = useViewerStore((s) => JSON.stringify(labelPins(layer, selectionsFor(s, layer.id))));
  const key = `${layer.lens.dataset.id}:${labelBackground(layer)}:${pinned}`;
  const [answer, setAnswer] = useState<{ mask: string; key: string; scan: LabelScan | null; error?: unknown }>();
  useEffect(() => {
    if (!deps) return;
    let alive = true;
    const mask = layer.lens.dataset.id;
    // Scrubbing through time must not read every frame it passes.
    const timer = setTimeout(() => {
      loadLabelObjects(deps, layer, JSON.parse(pinned) as (number | null)[]).then(
        (scan) => alive && setAnswer({ mask, key, scan }),
        (error: unknown) => alive && setAnswer({ mask, key, scan: null, error }),
      );
    }, 150);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
    // `key` is all the read depends on of `layer`, which is new on every opacity tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deps, key]);
  // The list of the frame before stays until this one's is there.
  const current = answer?.mask === layer.lens.dataset.id ? answer : undefined;
  return { scan: current?.scan ?? null, error: current?.error };
};

/** Frames a box of `layer`'s mask, keeping the angle in 3D. */
export const useZoomToBox = () => {
  const viewerApi = useViewerStoreApi();
  const modeApi = useModeStoreApi();
  return useCallback(
    (box: LabelBox, layer: LayerState) => {
      const viewer = viewerApi.getState();
      const { world, dims } = labelTarget(box, layer);
      const shown = selectionsFor(viewer, layer.id);
      for (const [axis, index] of Object.entries(dims)) {
        // Already at a time the object is there: stay.
        const at = shown[axis];
        if (at === undefined || at < box[axis][0] || at >= box[axis][1]) viewer.setDimSelection(axis, index);
      }
      if (modeApi.getState().displayMode !== "3D") viewer.setCurrentZ((world.min.z + world.max.z) / 2);
      if (!viewer.canvas) return;
      const margin = world.getSize(new THREE.Vector3()).multiplyScalar(0.15);
      const minHalfExtent = Math.max(viewer.worldUnitsPerPixel * 40, 1e-3);
      applyFitToCamera(padDegenerateAxes(world.clone().expandByVector(margin), minHalfExtent), viewer.canvas);
    },
    [viewerApi, modeApi],
  );
};

/** Zooms to a label by its id. Throws a sentence when it can't. */
export const useZoomToLabel = () => {
  const deps = useLabelDeps();
  const viewerApi = useViewerStoreApi();
  const zoomToBox = useZoomToBox();
  return useCallback(
    async (layer: LayerState, label: number) => {
      if (!deps) throw new Error("The data store is not connected yet.");
      const box = await findLabelBox(deps, layer, labelPins(layer, selectionsFor(viewerApi.getState(), layer.id)), label);
      if (!box) throw new Error(`Object ${label} was not found in this mask.`);
      zoomToBox(box, layer);
    },
    [deps, viewerApi, zoomToBox],
  );
};
