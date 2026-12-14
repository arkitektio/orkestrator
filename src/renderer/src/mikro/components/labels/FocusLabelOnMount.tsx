import { useEffect, useState } from "react";
import * as THREE from "three";
import { applyFitToCamera, padDegenerateAxes } from "@/core/data/scene/camera/cameraFit";
import { useGetLabelBoxTablesQuery } from "@/mikro/api/graphql";
import {
  AttributeServiceProvider,
  useAttributeServiceOrNull,
} from "@/mikro/lib/attributes/AttributeServiceProvider";
import { regionParentOf } from "../scene/platform/model/regionCopies";
import { isLabelLayerState, type LayerState } from "../scene/platform/model/layerModel";
import { SceneGuard } from "../scene/platform/stores/sceneScope";
import { useModeStoreApi } from "../scene/platform/stores/modeStore";
import { useSceneStore } from "../scene/platform/stores/sceneStore";
import { useViewerStoreApi, type ViewerState } from "../scene/platform/stores/viewerStore";
import { labelBoxSql, labelTarget, rowToBox, type LabelBox } from "./labelBox";

type Props = { mask: string; label: number };

/**
 * Opens a mask's scene zoomed in on one label, by the box a BOXED table the mask keys
 * holds for it. Fits once; the camera is the user's afterwards. Drop it anywhere under
 * `Scene.Provider`: it renders only its status chip.
 */
export const FocusLabelOnMount = (props: Props) => (
  <AttributeServiceProvider>
    <SceneGuard fallback={<Status>Label {props.label}: zooms in once a scene of this mask is open</Status>}>
      <FocusBody {...props} />
    </SceneGuard>
  </AttributeServiceProvider>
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
  const drawing = layers.filter(
    (layer) => layer.lens.dataset?.id === mask && regionParentOf(layer.id) === null,
  );
  return drawing.find(isLabelLayerState) ?? drawing[0];
};

const useLabelBox = (mask: string, label: number, active: boolean) => {
  const tables = useGetLabelBoxTablesQuery({ variables: { mask }, skip: !active });
  const engine = useAttributeServiceOrNull()?.engine ?? null;
  const table = tables.data?.tableDatasets[0];
  const [read, setRead] = useState<{ key: string; box?: LabelBox | null; error?: unknown }>();
  const key = `${table?.id}:${label}`;

  useEffect(() => {
    if (!active || !table || !engine) return;
    let alive = true;
    engine
      .readAcross([{ id: table.store.id }], (urlOf) => {
        const sql = labelBoxSql(table.columns, urlOf(table.store.id), label);
        if (!sql) throw new Error(`'${table.name}' declares no row key or no box`);
        return sql;
      })
      .then(
        (rows) => alive && setRead({ key, box: rows[0] ? rowToBox(rows[0]) : null }),
        (error) => alive && setRead({ key, error }),
      );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, active, table?.store.id, engine]);

  const current = read?.key === key ? read : undefined;
  return { tables, table, box: current?.box, error: current?.error ?? tables.error };
};

export type FocusStatus = { text: string; warn?: boolean };

/**
 * Zooms the scene to `label` of `mask` once it, the layer drawing the mask and the canvas
 * are there; once per (layer, box). Needs an `AttributeServiceProvider` and a ready scene.
 */
export const useFocusLabel = (
  mask: string,
  label: number | null,
  /** Bump to zoom to the same label again. */
  attempt = 0,
): FocusStatus | null => {
  const { tables, table, box, error } = useLabelBox(mask, label ?? -1, label !== null);
  const layer = useSceneStore((state) => maskLayer(state.layers, mask));
  const viewerApi = useViewerStoreApi();
  const modeApi = useModeStoreApi();
  const layerId = layer?.id ?? null;

  useEffect(() => {
    if (!box || !layer) return;
    let cancelled = false;
    let frame = 0;
    let unsubscribe: (() => void) | null = null;
    const focus = () => {
      const viewer = viewerApi.getState();
      const { world, dims } = labelTarget(box, layer);
      for (const [axis, index] of Object.entries(dims)) viewer.setDimSelection(axis, index);
      if (modeApi.getState().displayMode !== "3D") viewer.setCurrentZ((world.min.z + world.max.z) / 2);
      // After `InitialCameraFit`, which frames the whole scene in the commit installing the controls.
      frame = requestAnimationFrame(() => {
        const canvas = viewerApi.getState().canvas;
        if (cancelled || !canvas) return;
        const margin = world.getSize(new THREE.Vector3()).multiplyScalar(0.15);
        const minHalfExtent = Math.max(viewer.worldUnitsPerPixel * 40, 1e-3);
        applyFitToCamera(padDegenerateAxes(world.clone().expandByVector(margin), minHalfExtent), canvas);
      });
    };
    if (canvasReady(viewerApi.getState())) focus();
    else
      unsubscribe = viewerApi.subscribe((state) => {
        if (cancelled || !canvasReady(state)) return;
        unsubscribe?.();
        unsubscribe = null;
        focus();
      });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      unsubscribe?.();
    };
    // Once per (layer, box): a re-derived layer object must not yank the camera back.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layerId, box, attempt, viewerApi, modeApi]);

  if (label === null) return null;
  if (error) return { text: `Label ${label}: ${(error as Error).message ?? String(error)}`, warn: true };
  if (tables.data && !table)
    return { text: `No box table for this mask: run "Box labels" on it to zoom to a label.`, warn: true };
  if (box === null) return { text: `Label ${label} is not in ${table?.name}.`, warn: true };
  if (box && !layer) return { text: "This scene draws no layer of the mask.", warn: true };
  return { text: box ? `Label ${label}` : `Finding label ${label}…` };
};

const FocusBody = ({ mask, label }: Props) => {
  const status = useFocusLabel(mask, label);
  return status && <Status warn={status.warn}>{status.text}</Status>;
};
