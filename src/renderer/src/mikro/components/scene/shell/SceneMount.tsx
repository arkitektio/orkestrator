import { useEffect } from "react";
import type * as THREE from "three";
import { VolumeCompositor } from "../features/volume/VolumeCompositor";
import { useModeStore } from "../platform/stores/modeStore";
import { SceneCanvasRuntime, SceneDataRuntime } from "./SceneRuntime";
import { SceneVolume } from "./SceneVolume";

/**
 * A stage is a 3D canvas, so a mounted scene is planned in 3D whatever it prefers to open
 * as. A scene that states no preference (AUTO, what `create_scene` makes) opens in 2D, and
 * a 2D plan is one the volume layers below never draw: the mount showed nothing at all.
 * The stores are the mount's own, so the scene's page keeps its preference.
 */
const StageDisplayMode = () => {
  const displayMode = useModeStore((state) => state.displayMode);
  const setDisplayMode = useModeStore((state) => state.setDisplayMode);
  useEffect(() => {
    if (displayMode !== "3D") setDisplayMode("3D");
  }, [displayMode, setDisplayMode]);
  return null;
};

/**
 * A scene's 3D layers inside ANOTHER canvas (a stage that mounts it), under `Scene.Provider`
 * and the host's group for it (`frame`).
 *
 * What the viewport sets up for drawing, and nothing of its own: the host owns the camera
 * and its controls, the input, the tone mapping and the chrome. Viewing only: drawing and
 * probing read world points and are left to the viewport. The camera is published in the
 * frame's local units, so the bricks are planned for what the host shows.
 *
 * One per canvas: the volume compositor takes over the canvas' render loop.
 */
export const SceneMount = ({ frame }: { frame: THREE.Object3D | null }) => (
  <>
    <StageDisplayMode />
    {/* What every host that draws a scene renders (`SceneRuntime.tsx`); the
        stage's canvas is up already, so the data side goes in it too. */}
    <SceneDataRuntime />
    <SceneCanvasRuntime frame={frame} />
    <VolumeCompositor />
    <SceneVolume />
  </>
);
