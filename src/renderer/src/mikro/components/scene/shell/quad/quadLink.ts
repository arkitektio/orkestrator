import { createContext, useContext } from "react";
import { createStore, type StoreApi } from "zustand/vanilla";
import {
  viewToWorldPoint,
  worldToViewPoint,
  type ViewAxes,
  type ViewPlane,
} from "@/core/data/scene/coords/viewAxes";
import type { MaskDesignState } from "../../features/maskDesign/store/maskDesignStore";
import { remapViewPoint, unremapViewPoint, type DisplayRemap } from "../../platform/model/displayRemap";
import type { ModeState } from "../../platform/stores/modeStore";
import type { SceneState } from "../../platform/stores/sceneStore";
import type { ViewerState } from "../../platform/stores/viewerStore";

/**
 * The quad view's link: what its four panels share.
 *
 * The quad is four SCOPES of one scene (`QuadSceneFrame`): the page's own,
 * drawn in 3D, and three slice scopes looking in XY, XZ and YZ. A scope can
 * only slice the plane it was built for (its layers' axes and lattice derive
 * from the view), so three planes are three scopes, and nothing in one scope
 * sees another. This store is the one thing they all read: one cursor through
 * the volume and one cross-section zoom.
 *
 * The cursor is kept in WORLD spatial order (the world coordinate system's own
 * x, y, z, physical units). Every panel's three-space is a permutation of that
 * (`viewAxes.ts`), possibly stretched along one slot by the session's display
 * remap, so a panel converts in and out at its edge (`cursorToPanel`,
 * `panelToCursor`) and the store never holds a point in anyone's screen axes.
 */

export type QuadPanelId = ViewPlane | "3D";
export type WorldPoint = readonly [number, number, number];

export interface QuadLinkState {
  /** The shared position, world order; null until the 3D scope seeds it. */
  cursor: WorldPoint | null;
  /** Who moved it last: a panel does not re-centre on its own click. */
  cursorSource: QuadPanelId | null;
  /** The cross-section panels' shared orthographic zoom (pixels per unit). */
  zoom: number | null;
  zoomSource: QuadPanelId | "fit" | null;
  /** Each slice panel's fitted zoom, until someone zooms by hand. */
  fitZooms: Partial<Record<ViewPlane, number>>;
  userZoomed: boolean;
  /** The panel drawn over the whole frame, or none. */
  maximized: QuadPanelId | null;
  /** The slice panel under the pointer: the one the slice keys step. */
  hovered: ViewPlane | null;
  /**
   * Whether the cursor is drawn: the crosshair in the slice panels and the
   * planes in the 3D one. It runs through exactly what is being looked at, so
   * it can be put away (and steps aside by itself while a tool is held).
   */
  crosshair: boolean;
  setCursor: (cursor: WorldPoint, source: QuadPanelId) => void;
  setZoom: (zoom: number, source: QuadPanelId) => void;
  /**
   * A slice panel's zoom after its own fit. Until a hand zoom, the shared
   * zoom is the SMALLEST fit, so every panel shows all of its plane at one
   * scale; a refit (a resize) replaces that panel's entry.
   */
  offerFitZoom: (panel: ViewPlane, zoom: number) => void;
  setMaximized: (panel: QuadPanelId | null) => void;
  setHovered: (panel: ViewPlane | null) => void;
  setCrosshair: (on: boolean) => void;
}

const samePoint = (a: WorldPoint | null, b: WorldPoint): boolean =>
  a !== null && a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

export const createQuadLinkStore = (): StoreApi<QuadLinkState> =>
  createStore<QuadLinkState>((set, get) => ({
    cursor: null,
    cursorSource: null,
    zoom: null,
    zoomSource: null,
    fitZooms: {},
    userZoomed: false,
    maximized: null,
    hovered: null,
    crosshair: true,
    setCursor: (cursor, source) => {
      if (!cursor.every(Number.isFinite)) return;
      if (samePoint(get().cursor, cursor)) return;
      set({ cursor: [cursor[0], cursor[1], cursor[2]], cursorSource: source });
    },
    setZoom: (zoom, source) => {
      if (!(zoom > 0) || get().zoom === zoom) return;
      set({ zoom, zoomSource: source, userZoomed: true });
    },
    offerFitZoom: (panel, zoom) => {
      if (!(zoom > 0)) return;
      const fitZooms = { ...get().fitZooms, [panel]: zoom };
      if (get().userZoomed) {
        set({ fitZooms });
        return;
      }
      const smallest = Math.min(...Object.values(fitZooms).filter((value): value is number => value !== undefined));
      set({ fitZooms, zoom: smallest, zoomSource: "fit" });
    },
    setMaximized: (panel) => set({ maximized: panel }),
    setHovered: (panel) => {
      if (get().hovered !== panel) set({ hovered: panel });
    },
    setCrosshair: (on) => set({ crosshair: on }),
  }));

/**
 * What a key means to the slice panel under the pointer, in slices: Page
 * Down / Up and . / , step one (Neuroglancer's and Freeview's keys), with
 * Shift ten. Null for any other key.
 */
export const sliceStepForKey = (code: string, shift: boolean): number | null => {
  const direction = code === "PageDown" || code === "Period" ? 1 : code === "PageUp" || code === "Comma" ? -1 : 0;
  return direction === 0 ? null : direction * (shift ? 10 : 1);
};

/** A world point in a panel's three-space (its view, then the session's remap). */
export const cursorToPanel = (
  cursor: WorldPoint,
  view: ViewAxes | null | undefined,
  remap: DisplayRemap | null | undefined,
): [number, number, number] => remapViewPoint(worldToViewPoint(cursor, view), remap, view);

/** The inverse of `cursorToPanel`. */
export const panelToCursor = (
  point: readonly [number, number, number],
  view: ViewAxes | null | undefined,
  remap: DisplayRemap | null | undefined,
): WorldPoint => viewToWorldPoint(unremapViewPoint(point, remap, view), view);

/** The cursor moved along one panel's depth only: what scrubbing its slice means. */
export const cursorAtDepth = (
  cursor: WorldPoint,
  view: ViewAxes | null | undefined,
  remap: DisplayRemap | null | undefined,
  depth: number,
): WorldPoint => {
  const point = cursorToPanel(cursor, view, remap);
  point[2] = depth;
  return panelToCursor(point, view, remap);
};

/**
 * What a slice panel reads from the 3D scope: its stores, handed across the
 * scope boundary by `QuadSceneFrame`. The slice panels sit INSIDE the page's
 * provider and each provides its own scope, which shadows the page's contexts,
 * so these travel on a context of their own.
 */
export interface QuadPrimaryStores {
  sceneStore: StoreApi<SceneState>;
  viewerStore: StoreApi<ViewerState>;
  modeStore: StoreApi<ModeState>;
  /**
   * The mask designer's session. Unlike the others this one is not mirrored
   * but SHARED: a slice panel is given it in place of its own
   * (`QuadSceneFrame`), so the three planes paint the same voxels.
   */
  maskDesignStore: StoreApi<MaskDesignState>;
}

export interface QuadLinkValue {
  link: StoreApi<QuadLinkState>;
  primary: QuadPrimaryStores;
}

export const QuadLinkContext = createContext<QuadLinkValue | null>(null);

export const useQuadLink = (): QuadLinkValue => {
  const value = useContext(QuadLinkContext);
  if (!value) throw new Error("Missing QuadLinkContext: render inside QuadSceneFrame");
  return value;
};

/** RGB = XYZ, by WORLD slot: the colours `SceneAxis` and the probe guides use. */
export const WORLD_AXIS_COLORS = ["#ef4444", "#22c55e", "#3b82f6"] as const;
