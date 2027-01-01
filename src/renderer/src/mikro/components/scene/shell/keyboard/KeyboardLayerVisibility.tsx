import { useEffect, useRef } from "react";
import { regionParentOf } from "../../platform/model/regionCopies";
import { useSceneStoreApi } from "../../platform/stores/sceneStore";
import { isTypingTarget } from "../../platform/input/keyboardTarget";
import { useViewportRef } from "../../platform/input/sceneInput";
import { viewportHasKeys } from "../../platform/input/sceneKeys";
import { layerSlotForCode, soloPlan, toggledVisibility } from "./layerVisibilityKeys";

/**
 * Shift+1…Shift+0 toggle a channel's visibility by its position in the Layers
 * list, and Ctrl+Shift+1…0 solo it: that one shown, every other hidden; the
 * same chord again puts back what was shown before (`soloPlan`). Ctrl, not
 * ⌘, on every platform: ⌘⇧3/4/5 are macOS screenshots. Both are the fastest
 * way to answer "is that signal coming from this channel?", which otherwise
 * costs a trip to the sidebar and back for every comparison.
 *
 * The write is exactly what the eye button in `LayerRow` does (`updateLayer`
 * with a flipped `visible`), so the two stay in sync by construction and the
 * toggle is scene-local, not persisted.
 *
 * Reads the layers through the store API rather than subscribing to them: this
 * listener wants whatever the list holds at keypress time, and subscribing
 * would tear down and re-register the window handler on every layer edit —
 * including the ones it makes itself.
 */
export const KeyboardLayerVisibility = () => {
  const sceneApi = useSceneStoreApi();
  const viewport = useViewportRef();
  // What was shown before a solo, so the chord that ends it can put it back.
  const beforeSolo = useRef<Record<string, boolean> | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Shift, or Ctrl+Shift to solo. ⌘ and Alt chords are browser and OS
      // bindings, and holding the digit down should not strobe the channel.
      if (!e.shiftKey || e.metaKey || e.altKey || e.repeat || !viewportHasKeys(viewport.current)) return;
      if (isTypingTarget(e.target as { tagName?: string; isContentEditable?: boolean } | null)) {
        return;
      }

      const slot = layerSlotForCode(e.code);
      if (slot === null) return;

      const { layers, updateLayer } = sceneApi.getState();
      const layer = layers[slot];
      // A chord past the end of the list is not an error — the scene simply has
      // fewer channels than the digit row has keys.
      if (!layer) return;

      e.preventDefault();
      if (!e.ctrlKey) {
        updateLayer({ ...layer, visible: toggledVisibility(layer.visible) });
        return;
      }

      // Region copies follow their parent, so only the parents are written.
      const own = layers.filter((candidate) => regionParentOf(candidate.id) == null);
      const target = regionParentOf(layer.id) ?? layer.id;
      const plan = soloPlan(own, target, beforeSolo.current);
      beforeSolo.current = plan.remember;
      for (const candidate of own) {
        const visible = plan.writes[candidate.id];
        if (visible !== undefined) updateLayer({ ...candidate, visible });
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [sceneApi, viewport]);

  return null; // Headless: this is a binding, not a control.
};
