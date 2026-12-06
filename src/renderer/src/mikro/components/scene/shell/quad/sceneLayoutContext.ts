import { createContext, useContext } from "react";
import type { SceneLayout } from "../../platform/stores/sceneLayout";

/**
 * The layout switch, for a viewport whose host offers the quad
 * (`Scene.Viewport layouts`). Absent — null — everywhere else, and then the
 * view switch offers only 2D and 3D: a stage, a blok or the registration
 * workspace has no room for four panels and never shows the option.
 */
export interface SceneLayoutControl {
  layout: SceneLayout;
  setLayout: (layout: SceneLayout) => void;
}

export const SceneLayoutContext = createContext<SceneLayoutControl | null>(null);

export const useSceneLayoutControl = (): SceneLayoutControl | null => useContext(SceneLayoutContext);

/**
 * Where the page viewport's bottom bar goes while the quad is up: an overlay
 * over the WHOLE frame (`QuadSceneFrame`), not the 3D cell the viewport sits
 * in. The mode switch and the tool bars act on all four panels, so they span
 * them; inside the cell they were cut off at its edge. Null outside the quad:
 * the bar stays in the viewport.
 */
export const SceneHudSlotContext = createContext<HTMLElement | null>(null);

export const useSceneHudSlot = (): HTMLElement | null => useContext(SceneHudSlotContext);
