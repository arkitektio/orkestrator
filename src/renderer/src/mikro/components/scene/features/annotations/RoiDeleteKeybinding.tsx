import { useEffect } from "react";
import { useRoiSelectionStore } from "./roiSelectionStore";
import { useRoiDrawingStoreApi } from "./roiDrawingStore";
import { useDeleteSelectedRois } from "./useDeleteSelectedRois";
import { useViewportRef } from "../../platform/input/sceneInput";
import { viewportHasKeys } from "../../platform/input/sceneKeys";
import { isTypingTarget } from "../../platform/input/keyboardTarget";

/**
 * Backspace deletes the selected annotations — unless a shape is half-drawn,
 * when Backspace is the drawer's and removes its last point instead
 * (`RoiDrawer`). Headless and mounted in
 * `SceneViewport` — it cannot live in an annotation layer card, because sidebar
 * tabs unmount when inactive and the keybinding must not depend on which tab
 * the user happens to have open.
 */
export const RoiDeleteKeybinding = () => {
  const hasSelection = useRoiSelectionStore((s) => s.selectedRois.length > 0);
  const { deleteSelectedRois } = useDeleteSelectedRois();
  const roiDrawingApi = useRoiDrawingStoreApi();
  const viewport = useViewportRef();

  useEffect(() => {
    if (!hasSelection) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      // A held key that just took back a shape's last point must not go on to the selection.
      if (event.key !== "Backspace" || event.repeat || !viewportHasKeys(viewport.current)) return;
      if (isTypingTarget(event.target as HTMLElement | null)) return;
      if (roiDrawingApi.getState().shapeInProgress) return;

      event.preventDefault();
      void deleteSelectedRois();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [deleteSelectedRois, hasSelection, roiDrawingApi, viewport]);

  return null;
};
