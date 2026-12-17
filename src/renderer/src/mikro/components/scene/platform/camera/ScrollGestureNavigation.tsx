import { useEffect } from "react";
import { useThree } from "@react-three/fiber";

import { useSettings } from "@/core/settings/store/SettingsContext";
import { attachScrollNavigation } from "@/core/data/scene/camera/scrollNavigation";
import { useModeStoreApi } from "../stores/modeStore";
import { useViewerStoreApi } from "../stores/viewerStore";
import { useCameraInteraction } from "../input/sceneInput";

/**
 * The trackpad half of the movement grammar (`platform/input/navigationBindings`):
 *
 * - two-finger SWIPE pans in 2D and orbits in 3D;
 * - PINCH (Ctrl + wheel) zooms, in proportion to the pinch;
 * - a mouse wheel keeps zooming the controls' own way;
 * - Shift + wheel is the z slider's (`KeyboardModeController`), untouched.
 *
 * The gesture itself is core's (`attachScrollNavigation`); this binds it to the
 * scene's stores and the `sceneScrollGesture` setting.
 */
export const ScrollGestureNavigation = () => {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls);
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  const modeApi = useModeStoreApi();
  const cameraInteraction = useCameraInteraction();
  const viewerApi = useViewerStoreApi();
  const { settings } = useSettings();
  const setting = settings.sceneScrollGesture;

  useEffect(
    () =>
      attachScrollNavigation({
        element: gl.domElement,
        camera,
        controls,
        setting,
        orbits: () => modeApi.getState().displayMode === "3D",
        // Shift is z, or the controls' own zoom in 3D; in the crop's depth
        // phase the wheel sets the depth (`CropBoxGesture`).
        skip: (event) => event.shiftKey || viewerApi.getState().cropPhase === "depth",
        onMove: () => {
          cameraInteraction.wheel(performance.now()); // the motion gate's tick
          invalidate();
        },
      }),
    [camera, controls, gl, invalidate, modeApi, setting, cameraInteraction, viewerApi],
  );

  return null;
};
