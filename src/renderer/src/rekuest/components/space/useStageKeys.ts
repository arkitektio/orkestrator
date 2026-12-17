import { inOverlay } from "@/core/data/scene/input/inOverlay";
import { isSceneNavigationTarget, isTypingTarget } from "@/core/dnd/keyboardTarget";
import { useLatestRef } from "@/core/util/hooks/useLatestRef";
import * as React from "react";
import type { Tool } from "./stageStore";
import { useStageStoreApi } from "./stageStore";

/** An arrow pressed for the selected thing: along which screen axis, which way, and whether Shift asks for more. */
export type ArrowPress = { axis: "horizontal" | "vertical"; sign: 1 | -1; big: boolean };

/**
 * The stage's keys besides the view's (`StageCamera`): L, R, A and P show the slots, every robot's
 * reach and range, and every taught route; with a thing selected, M T S choose what is done to it, D detaches or attaches
 * it, ⌫ / Delete takes it out of the room (staged), the arrows act by the tool and Escape lets it go. Left alone while typing, in a menu or dialog, with Ctrl/⌘/Alt, in a hidden
 * tab (`active`), and while a thing is in the hand.
 */
export const useStageKeys = (options: {
  active: boolean;
  box: React.RefObject<HTMLElement | null>;
  canResize: boolean;
  onArrow: (tool: Tool, press: ArrowPress) => void;
  onToggleAttached: () => void;
  /** Take the selected thing out of the room: staged, written by Save. */
  onTakeOut: () => void;
}) => {
  const store = useStageStoreApi();
  const latest = useLatestRef(options);

  React.useEffect(() => {
    if (!options.active) return;
    const ours = (event: KeyboardEvent): boolean =>
      !event.ctrlKey && !event.metaKey && !event.altKey && !isTypingTarget(event.target as HTMLElement | null) && !inOverlay(event.target);

    // Capture: the app's `SelectionBox` stops every Escape on `document`.
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !ours(event)) return;
      const { selected, shortcuts, select } = store.getState();
      if (!selected || shortcuts) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      select(null);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || !ours(event)) return;
      const { selected, tool, setTool, toggleSlots, toggleReach, toggleRange, toggleRoutes, shortcuts } = store.getState();
      if (shortcuts) return;
      const { box, canResize, onArrow, onToggleAttached, onTakeOut } = latest.current;
      if (event.key.startsWith("Arrow")) {
        if (!selected) return;
        // Theirs when nothing is focused, or one of the stage's own buttons is.
        const target = event.target as HTMLElement | null;
        if (!isSceneNavigationTarget(target) && !box.current?.contains(target)) return;
        event.preventDefault();
        onArrow(tool, {
          axis: event.key === "ArrowLeft" || event.key === "ArrowRight" ? "horizontal" : "vertical",
          sign: event.key === "ArrowUp" || event.key === "ArrowRight" ? 1 : -1,
          big: event.shiftKey,
        });
        return;
      }
      if (event.repeat) return;
      if (event.key === "Backspace" || event.key === "Delete") {
        if (!selected) return;
        event.preventDefault();
        onTakeOut();
        return;
      }
      const letter = event.key.toLowerCase();
      if (letter === "l") toggleSlots();
      else if (letter === "r") toggleReach();
      else if (letter === "a") toggleRange();
      else if (letter === "p") toggleRoutes();
      else if (!selected) return;
      else if (letter === "m") setTool("move");
      else if (letter === "t") setTool("turn");
      else if (letter === "s" && canResize) setTool("resize");
      else if (letter === "d") onToggleAttached();
      else return;
      event.preventDefault();
    };

    window.addEventListener("keydown", onEscape, true);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onEscape, true);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [options.active, latest, store]);
};
