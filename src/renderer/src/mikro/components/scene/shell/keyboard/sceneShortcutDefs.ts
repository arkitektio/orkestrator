import type { SceneShortcutGroup } from "@/core/data/scene/chrome/ShortcutsSheet";
import { DESIGN_TOOLS } from "../../features/meshDesign/tools/registry";
import { MASK_TOOLS } from "../../features/maskDesign/tools/registry";

/**
 * Every key the scene answers to, in one place.
 *
 * The bindings themselves each need their own logic and live with the component
 * that owns them, so this table cannot *drive* them — but it is the only thing
 * the shortcuts sheet reads, which at least means there is a single list to keep
 * honest rather than a help screen quietly drifting from the code.
 *
 * Adding a binding? Add it here in the same commit.
 */
export type { SceneShortcut, SceneShortcutGroup } from "@/core/data/scene/chrome/ShortcutsSheet";

export const SCENE_SHORTCUTS: SceneShortcutGroup[] = [
  {
    // The same in every mode and view (`platform/input/navigationBindings`).
    title: "Move the view",
    shortcuts: [
      { keys: ["Space", "drag"], description: "Pan, whatever tool is active" },
      { keys: ["middle-drag"], description: "Pan" },
      { keys: ["right-drag"], description: "Orbit (3D) · pan (2D)" },
      { keys: ["scroll"], description: "Zoom (mouse) · pan or orbit (trackpad swipe)" },
      { keys: ["pinch"], description: "Zoom" },
      { keys: ["Shift", "scroll"], description: "Scrub through Z (2D)" },
    ],
  },
  {
    title: "Navigate",
    shortcuts: [
      { keys: ["←", "→", "↑", "↓"], description: "Pan the view" },
      { keys: ["Shift", "↑"], description: "Zoom in" },
      { keys: ["Shift", "↓"], description: "Zoom out" },
      { keys: ["Shift", "←"], description: "Turn left (3D)" },
      { keys: ["Shift", "→"], description: "Turn right (3D)" },
      { keys: ["F"], description: "Frame the whole scene" },
      { keys: ["double-click"], description: "Center on that point (3D)" },
    ],
  },
  {
    title: "Move through the data",
    shortcuts: [
      { keys: ["Shift", "←"], description: "Previous Z slice (2D)" },
      { keys: ["Shift", "→"], description: "Next Z slice (2D)" },
      { keys: ["Page Up", "Page Down"], description: "Step the slice panel under the pointer (quad); also , and . — Shift: ten slices" },
      { keys: ["Shift", "scroll"], description: "Scrub the slice panel under the pointer (quad)" },
      { keys: ["Shift", "1…0"], description: "Show or hide that channel" },
      { keys: ["Ctrl", "Shift", "1…0"], description: "Show only that channel; again to bring the others back" },
    ],
  },
  {
    title: "Crop the scene",
    shortcuts: [
      { keys: ["S"], description: "Enter crop mode (again to leave it)" },
      { keys: ["click"], description: "Set the first corner, then the opposite one (applies in 2D), then apply (3D)" },
      { keys: ["move up / down"], description: "Grow or shrink the box through Z, after the second click (3D)" },
      { keys: ["Esc"], description: "Remove the crop box, the whole image again (after leaving annotating, if that is on)" },
      { keys: ["Shift", "S"], description: "Remove the crop box" },
    ],
  },
  {
    title: "Tools",
    shortcuts: [
      { keys: ["A"], description: "Hold to annotate (a shape started meanwhile keeps the mode until it is done)" },
      { keys: ["double-click"], description: "Start an annotation (drag alone moves the view)" },
      { keys: ["Backspace"], description: "Remove the last point (the last one discards the shape and leaves annotating)" },
      { keys: ["Esc"], description: "Discard the shape being drawn and leave annotating" },
      { keys: ["P"], description: "Hold to probe" },
      { keys: ["M"], description: "Hold to design meshes" },
      { keys: ["D"], description: "Draw a path from the probe" },
      { keys: ["Q"], description: "Hold to colour 3D volumes by depth (warm = near, cool = far), shaded as relief" },
      { keys: ["Shift", "Q"], description: "Hold to shade 3D volumes as relief, keeping their colours" },
      { keys: ["Double-click"], description: "What is here: the values at that point, every shape overlapping it, the mesh, what runs on this slice (2D) or selection (3D), and Center view here (3D)" },
      { keys: ["Right-click"], description: "The same menu as a double-click, at the pointer" },
    ],
  },
  {
    title: "Mesh design",
    shortcuts: [
      // One entry per registered tool — a tool cannot exist half-documented.
      ...DESIGN_TOOLS.map((tool) => tool.shortcut),
      { keys: ["Esc"], description: "Forget the first click of a two-click tool" },
      { keys: ["⌘", "Z"], description: "Undo the last step, a reconstruction included (⇧ redoes)" },
    ],
  },
  {
    title: "Mask design",
    shortcuts: [
      ...MASK_TOOLS.map((tool) => tool.shortcut),
      { keys: ["N"], description: "Start a new object" },
      { keys: ["Del"], description: "Delete the active object, everywhere in the mask (fn ⌫ on a Mac)" },
      { keys: ["[", "]"], description: "Smaller or larger brush" },
      { keys: ["C"], description: "Copy the active object onto this slice from the nearest slice that has it" },
      { keys: ["T"], description: "Fill in the active object on the slices between the ones it is drawn on" },
      { keys: ["3"], description: "Paint, erase and fill through the slices (a ball, a 3D region), or on this one only" },
      { keys: ["O"], description: "Draw the mask as outlines, or filled" },
      { keys: ["⌘", "Z"], description: "Undo the last stroke, fill, merge or deletion (⇧ redoes)" },
    ],
  },
  {
    title: "Help",
    shortcuts: [
      { keys: ["?"], description: "Show this list" },
      { keys: ["Esc"], description: "Close it again" },
    ],
  },
];
