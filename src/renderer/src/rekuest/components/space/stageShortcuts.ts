import type { SceneShortcutGroup } from "@/core/data/scene/chrome/ShortcutsSheet";

/** Every key and gesture the room stage answers to: what the `?` sheet shows. Add a binding here in the same commit. */
export const STAGE_SHORTCUTS: SceneShortcutGroup[] = [
  {
    title: "Move the view",
    shortcuts: [
      { keys: ["drag"], description: "Pan" },
      { keys: ["right-drag"], description: "Orbit" },
      { keys: ["scroll"], description: "Zoom (mouse) · orbit (trackpad swipe)" },
      { keys: ["pinch"], description: "Zoom" },
      { keys: ["←", "→", "↑", "↓"], description: "Pan, with nothing selected" },
      { keys: ["Shift", "↑", "↓"], description: "Zoom in or out, with nothing selected" },
      { keys: ["Shift", "←", "→"], description: "Turn the view, with nothing selected" },
      { keys: ["F"], description: "Frame everything" },
    ],
  },
  {
    title: "Pick a thing",
    shortcuts: [
      { keys: ["click"], description: "Select it" },
      { keys: ["double-click"], description: "Center the view on it" },
      { keys: ["right-click"], description: "Open its menu, or the room's on the floor" },
      { keys: ["Esc"], description: "Select nothing" },
    ],
  },
  {
    title: "Arrange the selected thing",
    shortcuts: [
      { keys: ["drag"], description: "Put it on another spot, another thing or the floor" },
      { keys: ["M"], description: "Move: the arrow keys nudge it 1 cm (Shift: 10 cm)" },
      { keys: ["T"], description: "Turn: ← → turn it 15° (Shift: 90°)" },
      { keys: ["S"], description: "Resize a box: ↑ ↓ by 5% (Shift: 25%)" },
      { keys: ["D"], description: "Detach it, so it floats, or attach it again" },
      { keys: ["⌫"], description: "Take it out of the room (with what sits on it), until Save" },
    ],
  },
  {
    title: "Show",
    shortcuts: [
      { keys: ["L"], description: "Every slot in the room" },
      { keys: ["R"], description: "Every robot's reach: where it can get to" },
      { keys: ["A"], description: "Every robot's range: where it may drive" },
      { keys: ["P"], description: "Every taught route, slot to slot through its teach points" },
      { keys: ["?"], description: "This list" },
    ],
  },
];
