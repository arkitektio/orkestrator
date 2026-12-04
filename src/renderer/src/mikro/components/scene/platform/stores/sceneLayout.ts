import { create } from "zustand";
import { PreferredView } from "@/mikro/api/graphql";

/**
 * How a scene's viewport is laid out: one view (2D or 3D, the scope's own
 * `displayMode`), or the quad — three linked orthogonal cross-sections beside
 * the 3D view (`shell/quad`).
 *
 * Not a third `DisplayMode`: "2D" | "3D" is branched on with ternaries all
 * through the renderer (brick spec, camera rig, camera state), and a third
 * value would silently take the 3D branch in every one of them. The quad is a
 * LAYOUT of scopes, each of which is plainly 2D or 3D.
 *
 * Outside the scene scope for the same reason as `sceneViewAxes.ts`: per scene,
 * for this session, surviving a scope rebuild. Until the session chooses, the
 * scene's own `preferredView` decides.
 */
export type SceneLayout = "single" | "quad";

const useSceneLayoutStore = create<{
  byScene: Record<string, SceneLayout>;
  set: (sceneId: string, layout: SceneLayout) => void;
}>((set) => ({
  byScene: {},
  set: (sceneId, layout) => set((state) => ({ byScene: { ...state.byScene, [sceneId]: layout } })),
}));

/** What the scene opens in when the session has not chosen. */
export const layoutForPreferredView = (preferredView: PreferredView | null | undefined): SceneLayout =>
  preferredView === PreferredView.Quad ? "quad" : "single";

export const useSceneLayout = (
  sceneId: string | null | undefined,
  preferredView: PreferredView | null | undefined,
): SceneLayout =>
  useSceneLayoutStore(
    (state) => (sceneId ? state.byScene[sceneId] : undefined) ?? layoutForPreferredView(preferredView),
  );

export const useSetSceneLayout = () => useSceneLayoutStore((state) => state.set);
