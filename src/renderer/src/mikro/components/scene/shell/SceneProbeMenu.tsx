import { useEffect } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";

import { useRoiSelectionStoreApi } from "../features/annotations/roiSelectionStore";
import { isDrawingTool, useRoiDrawingStoreApi } from "../features/annotations/roiDrawingStore";
import { probeAtPixel } from "../features/probe/menu/probeAtPixel";
import { useProbeMenuStoreApi } from "../features/probe/menu/probeMenuSlice";
import { asRecenterControls, recenterAt } from "../platform/camera/recenterAt";
import { useOptionalSceneFloatStoreApi } from "../platform/float/floatStore";
import { useGpuPicker } from "../platform/draw/useGpuPicker";
import { useAnimationStoreApi } from "../platform/stores/animationStore";
import { designArmedOf, useModeStoreApi } from "../platform/stores/modeStore";
import { useSceneStoreApi } from "../platform/stores/sceneStore";
import { createContextGesture } from "@/core/data/scene/input/contextGesture";
import { meshCollectionStructure } from "./sceneContextTarget";

/**
 * Double-click or right-click on the canvas → the probe menu at that pixel
 * (`features/probe/menu/ProbeFloat`): the values there, every shape
 * overlapping the point, the mesh under it, and what runs on the layer on
 * screen. One menu about the point, wherever the click lands — on a shape, a
 * mesh or the image. (A single click on a shape only selects it.)
 *
 * The RIGHT-click is a click, not a drag: the right button also pans
 * (NAVIGATE) or orbits (the tool modes), so the menu opens on release, and
 * only when the pointer stayed put. That is also why the native `contextmenu`
 * event is not used — it fires on press on Linux, before anyone can tell a
 * click from a drag (and OrbitControls cancels it anyway). What counts as
 * that click, macOS's Control-click and a release that is never reported
 * included, is `contextGesture`.
 *
 * The DOUBLE-click is a DOM "dblclick" on the canvas, in 2D and 3D. Not while
 * a tool owns it: a shape tool (a double-click starts or closes a shape,
 * `RoiDrawer`), the brush, an armed design tool, a crop being drawn
 * (`CropBoxGesture` also swallows the dblclick its own clicks synthesize). It
 * used to recenter the view in 3D; that is the menu's "Center view here" now.
 *
 * What is at the pixel is resolved synchronously (`probeAtPixel`); the mesh
 * by a one-shot id-buffer pick, a frame later — the menu opens when it
 * answers. Without the GPU picker there is no mesh row. A handler prop on the
 * mesh layer would put every mounted cell into R3F's raycast set for each
 * click and orbit start (P20, `platform/probe/probeGating.ts`).
 *
 * Also owns the pointer CURSOR over a hovered annotation, the cheapest "you
 * are on it" there is.
 */
export const SceneProbeMenu = () => {
  const gl = useThree((s) => s.gl);
  const get = useThree((s) => s.get);
  const picker = useGpuPicker();
  const selectionApi = useRoiSelectionStoreApi();
  const drawingApi = useRoiDrawingStoreApi();
  const sceneApi = useSceneStoreApi();
  const menuApi = useProbeMenuStoreApi();
  const modeApi = useModeStoreApi();
  const animationApi = useAnimationStoreApi();
  const floatApi = useOptionalSceneFloatStoreApi();

  useEffect(() => {
    const canvas = gl.domElement;
    const applyCursor = () => {
      canvas.style.cursor = selectionApi.getState().hoveredRoi ? "pointer" : "";
    };
    applyCursor();
    const unsubscribe = selectionApi.subscribe((state, previous) => {
      if ((state.hoveredRoi === null) !== (previous.hoveredRoi === null)) applyCursor();
    });
    return () => {
      unsubscribe();
      canvas.style.cursor = "";
    };
  }, [gl, selectionApi]);

  useEffect(() => {
    const canvas = gl.domElement;
    const raycaster = new THREE.Raycaster(); // locally owned — not R3F's shared one

    const open = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      const { camera, controls, invalidate } = get();
      raycaster.setFromCamera(new THREE.Vector2((x / rect.width) * 2 - 1, -(y / rect.height) * 2 + 1), camera);
      const ray = raycaster.ray.clone();

      const mode = modeApi.getState();
      const viewer = menuApi.getState();
      const selection = selectionApi.getState();
      const layers = sceneApi.getState().layers;
      const found = probeAtPixel({
        ray,
        canvasPoint: { x, y },
        camera,
        controls,
        displayMode: mode.displayMode,
        layers,
        viewer,
        visibleRois: selection.visibleRois,
        hoveredRoi: selection.hoveredRoi,
      });

      // 3D only, on content, while nothing else owns the orbit target.
      const ctrl = asRecenterControls(controls);
      const world = found.world;
      const recenter =
        mode.displayMode === "3D" && world && ctrl && !mode.pivotOnProbe
          ? () => {
              if (animationApi.getState().playingId !== null) return; // the player owns the camera
              recenterAt({ camera, controls: ctrl, invalidate }, world);
            }
          : null;

      const show = (pickedLayerId: string | null) => {
        // One float at a time: this one replaces a shape's card or a mesh's.
        selectionApi.getState().closeRoiMenu();
        floatApi?.getState().close();
        menuApi.getState().openProbeMenu({
          ...found,
          mesh: pickedLayerId ? meshCollectionStructure(pickedLayerId, sceneApi.getState().sceneLayers) : null,
          recenter,
        });
      };
      if (!picker) {
        show(null);
        return;
      }
      picker.pick("click", { clientX, clientY, camera }, (hit) => show(hit?.key ?? null));
    };

    // The right-click.
    const gesture = createContextGesture({
      mac: /mac/i.test(navigator.platform),
      onClick: ({ x, y }) => open(x, y),
    });

    // The double-click, unless a tool owns it.
    const onDoubleClick = (event: MouseEvent) => {
      if (event.button !== 0) return;
      const mode = modeApi.getState();
      const tool = drawingApi.getState().activeTool;
      if (mode.interactionMode === "ANNOTATE" && (isDrawingTool(tool) || tool === "BRUSH")) return;
      if (mode.interactionMode === "DESIGN" && designArmedOf(mode)) return;
      if (menuApi.getState().cropPhase !== "idle") return;
      open(event.clientX, event.clientY);
    };

    // Moves and releases are heard on the window: the press may be captured
    // elsewhere, and the release may come as a move with no button held.
    canvas.addEventListener("pointerdown", gesture.down);
    window.addEventListener("pointermove", gesture.move);
    window.addEventListener("pointerup", gesture.up);
    window.addEventListener("pointercancel", gesture.cancel);
    canvas.addEventListener("dblclick", onDoubleClick);
    return () => {
      canvas.removeEventListener("pointerdown", gesture.down);
      window.removeEventListener("pointermove", gesture.move);
      window.removeEventListener("pointerup", gesture.up);
      window.removeEventListener("pointercancel", gesture.cancel);
      canvas.removeEventListener("dblclick", onDoubleClick);
    };
  }, [gl, get, picker, selectionApi, drawingApi, sceneApi, menuApi, modeApi, animationApi, floatApi]);

  return null;
};
