import { ShortcutsSheet } from "@/core/data/scene/chrome/ShortcutsSheet";
import { useState } from "react";
import { SCENE_SHORTCUTS } from "./sceneShortcutDefs";

/** The scene's shortcuts, on `?`. */
export const SceneShortcuts = () => {
  const [open, setOpen] = useState(false);
  return <ShortcutsSheet groups={SCENE_SHORTCUTS} open={open} onOpenChange={setOpen} />;
};
