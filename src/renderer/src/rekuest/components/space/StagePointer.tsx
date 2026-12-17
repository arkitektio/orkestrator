import { createContextGesture } from "@/core/data/scene/input/contextGesture";
import { useThree } from "@react-three/fiber";
import * as React from "react";
import { type StageHandle, thingAt } from "./landing";
import { useStageStoreApi } from "./stageStore";

/** Hands the canvas's camera and scene out, for a drop that lands outside the canvas's own events. */
export const StageBridge = ({ handle }: { handle: React.MutableRefObject<StageHandle | null> }) => {
  const camera = useThree((state) => state.camera);
  const scene = useThree((state) => state.scene);
  const gl = useThree((state) => state.gl);
  React.useEffect(() => {
    handle.current = { camera, scene, canvas: gl.domElement };
    return () => {
      handle.current = null;
    };
  }, [camera, scene, gl, handle]);
  return null;
};

/** The right-click, told from the right-drag that orbits: the menu of the thing under it, or the room's. */
export const StageContextMenu = ({ stage }: { stage: React.MutableRefObject<StageHandle | null> }) => {
  const canvas = useThree((state) => state.gl).domElement;
  const store = useStageStoreApi();
  React.useEffect(() => {
    const gesture = createContextGesture({
      mac: /mac/i.test(navigator.platform),
      onClick: ({ x, y }) => {
        if (!stage.current) return;
        const rect = canvas.getBoundingClientRect();
        store.getState().openMenu({ x: x - rect.left, y: y - rect.top, agent: thingAt(stage.current, { clientX: x, clientY: y }) });
      },
    });
    canvas.addEventListener("pointerdown", gesture.down);
    window.addEventListener("pointermove", gesture.move);
    window.addEventListener("pointerup", gesture.up);
    window.addEventListener("pointercancel", gesture.cancel);
    return () => {
      canvas.removeEventListener("pointerdown", gesture.down);
      window.removeEventListener("pointermove", gesture.move);
      window.removeEventListener("pointerup", gesture.up);
      window.removeEventListener("pointercancel", gesture.cancel);
    };
  }, [canvas, stage, store]);
  return null;
};
