import type { Structure } from "@/core/types";

import type { ClickAnchor } from "../../../platform/float/pointFloatAnchor";
import type { ProbeResult } from "../../../platform/probe/probeTypes";
import { makeViewerSliceHooks, type ViewerSliceOf } from "../../../platform/stores/viewerStore";
import type { VisibleRoi } from "../../annotations/roiSelectionStore";
import type { LayerRunSnapshot } from "../../layerRun/layerRunSnapshot";

/**
 * A double-click or right-click on the canvas: what is at that pixel
 * (`probeAtPixel`), SNAPSHOT at the click — scrubbing z or t while the menu
 * is open does not move what it is about.
 */
export type ProbeMenuRequest = {
  /** Where the float attaches. */
  anchor: ClickAnchor;
  /** The point itself, in world space; null on the background. */
  world: [number, number, number] | null;
  /**
   * The readout at the point, owned by no layer (`layerId: ""`): every
   * visible layer is read AT it (`readInfoLayers`), again while values are
   * still loading. Null when nothing can be read there (3D with no volume
   * answering, the background).
   */
  hit: ProbeResult | null;
  /** 3D: the first mask object along the ray, which the volume's `hit` may lie in front of or
   * behind. In 2D the readings at `hit` say it. */
  maskObject: { layerId: string; label: number } | null;
  /** Every shape overlapping the point, most specific first (`roisAtPoint`). */
  rois: readonly VisibleRoi[];
  /** The mesh collection under the pixel, when the id-buffer pick hit one. */
  mesh: Structure | null;
  /** The image layer the scene runs on, cut as it was on screen. */
  layerRun: { layerId: string; snapshot: LayerRunSnapshot } | null;
  /**
   * "Center view here" (3D): recenter the orbit on the point. Built by the
   * canvas side, which holds the camera; null where it does not apply (2D,
   * the background, the probe pivot owning the target).
   */
  recenter: (() => void) | null;
  /** Bumped per open, so a second click reopens the menu fresh. */
  serial: number;
};

/**
 * The probe menu's slice of the viewer store: the canvas
 * (`shell/SceneProbeMenu`) opens it, the DOM overlay (`ProbeFloat`) draws it.
 * Click cadence.
 */
export interface ProbeMenuSlice {
  probeMenu: ProbeMenuRequest | null;
  openProbeMenu: (request: Omit<ProbeMenuRequest, "serial">) => void;
  /** Close; with `serial`, only if that is still the one open. */
  closeProbeMenu: (serial?: number) => void;
}

export const createProbeMenuSlice: ViewerSliceOf<ProbeMenuSlice> = (set, get) => ({
  probeMenu: null,
  openProbeMenu: (request) =>
    set((state) => ({
      probeMenu: { ...request, serial: (state.probeMenu?.serial ?? 0) + 1 },
    })),
  closeProbeMenu: (serial) => {
    const open = get().probeMenu;
    if (!open || (serial !== undefined && open.serial !== serial)) return;
    set({ probeMenu: null });
  },
});

export const { useSlice: useProbeMenuStore, useSliceApi: useProbeMenuStoreApi } =
  makeViewerSliceHooks<ProbeMenuSlice>();
