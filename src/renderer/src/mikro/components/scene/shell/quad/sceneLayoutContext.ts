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
