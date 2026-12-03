import { Brush, Eraser, Lasso, Merge, PaintBucket, Pipette, WandSparkles, type LucideIcon } from "lucide-react";

import type { MaskToolId } from "../../../platform/stores/modeStore";

/**
 * The mask designer's tools, all gestures on the flat view's current plane.
 * DESIGN's contract, unchanged: a tool ACTS while its key is HELD
 * (`modeStore.maskTool`); a click on its button, or the key, also SELECTS it
 * (`selectedMaskTool`, whose panel shows). The capture lives in
 * `ui/MaskDesignSession.tsx`; what each tool does to the voxels is
 * `tools/apply.ts`.
 *
 * Keys stay clear of the scene's own (A/P/M holds, S crop, F frame, D path,
 * Q depth, Space) — the registry test checks. The mesh tools' keys are not
 * live while a mask session has DESIGN (`designTarget`), so B and G may mean
 * one thing there and another here.
 */
export type MaskTool = {
  id: MaskToolId;
  key: string;
  label: string;
  icon: LucideIcon;
  /** The toolbar's status line while held (prefixed "Hold K —" until it is). */
  hint: string;
  shortcut: { keys: string[]; description: string };
};

export const MASK_TOOLS: readonly MaskTool[] = [
  {
    id: "paint",
    key: "b",
    label: "Paint",
    icon: Brush,
    hint: "Drag to paint the active object",
    shortcut: { keys: ["B"], description: "Hold to paint the active object" },
  },
  {
    id: "erase",
    key: "e",
    label: "Erase",
    icon: Eraser,
    hint: "Drag to erase back to background",
    shortcut: { keys: ["E"], description: "Hold to erase" },
  },
  {
    id: "fill",
    key: "g",
    label: "Fill",
    icon: PaintBucket,
    hint: "Click a closed region to fill it with the active object",
    shortcut: { keys: ["G"], description: "Hold and click to fill a region" },
  },
  {
    id: "wand",
    key: "w",
    label: "Wand",
    icon: WandSparkles,
    hint: "Click to fill the region the image says belongs together",
    shortcut: { keys: ["W"], description: "Hold and click to fill a region grown over the image" },
  },
  {
    id: "lasso",
    key: "l",
    label: "Lasso",
    icon: Lasso,
    hint: "Drag around an area to fill it with the active object",
    shortcut: { keys: ["L"], description: "Hold and drag around an area to fill it" },
  },
  {
    id: "pick",
    key: "i",
    label: "Pick",
    icon: Pipette,
    hint: "Click an object to make it the active one",
    shortcut: { keys: ["I"], description: "Hold and click an object to make it active" },
  },
  {
    id: "merge",
    key: "j",
    label: "Join",
    icon: Merge,
    hint: "Click an object to merge it into the active one, everywhere in the mask",
    shortcut: { keys: ["J"], description: "Hold and click an object to merge it into the active one" },
  },
];

/** Keys the scene binds itself, which no mask tool may take. */
export const RESERVED_SCENE_KEYS = ["a", "p", "m", "s", "f", "d", "q", "n", " ", "?"] as const;

export const maskToolById = (id: MaskToolId | null | undefined): MaskTool | undefined =>
  MASK_TOOLS.find((tool) => tool.id === id);

export const maskToolByKey = (key: string): MaskTool | undefined => MASK_TOOLS.find((tool) => tool.key === key);
