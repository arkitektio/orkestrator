import { useEffect } from "react";
import { createRafCoalescer } from "@/core/data/scene/perf/rafCoalesce";
import { useModeStoreApi, type DesignTarget, type InteractionMode } from "../../platform/stores/modeStore";
import { useSceneStoreApi } from "../../platform/stores/sceneStore";
import { useViewerStoreApi } from "../../platform/stores/viewerStore";
import { mirrorLayers } from "./layerMirror";
import { useQuadLink } from "./quadLink";

/**
 * The modes a slice panel offers: it navigates, probes, and draws a mask —
 * the one DESIGN target made of plane gestures. A mesh design is shaped in the
 * 3D panel, and a slice panel navigates meanwhile.
 */
export const followerModeOf = (mode: InteractionMode, target: DesignTarget): InteractionMode =>
  mode === "PROBE" ? "PROBE" : mode === "DESIGN" && target === "mask" ? "DESIGN" : "NAVIGATE";

/**
 * Keeps a slice panel's scope looking like the 3D scope: layer looks
 * (`layerMirror.ts`), the non-spatial dims (time, …), the probe targets, the
 * interaction mode and the held keys (Space's hand, the mask tool). One way
 * only — the slice panels carry no layer UI and no keyboard handlers;
 * everything is edited on the 3D scope, whose stores the page's sidebar binds
 * to, and its `KeyboardModeController` is the one that hears a tool's key.
 *
 * Mounted inside the slice panel's scope (it writes there), reading the 3D
 * scope through the quad link. Layer copies go out at most once per frame: a
 * contrast drag replaces the 3D layer sixty times a second, and each copy
 * re-renders a panel's materials (P17).
 */
export const QuadFollowerMirror = () => {
  const { primary } = useQuadLink();
  const sceneApi = useSceneStoreApi();
  const viewerApi = useViewerStoreApi();
  const modeApi = useModeStoreApi();

  useEffect(() => {
    const syncLayers = () => {
      const changed = mirrorLayers(primary.sceneStore.getState().layers, sceneApi.getState().layers);
      const { updateLayer } = sceneApi.getState();
      for (const layer of changed) updateLayer(layer);
    };
    const coalescer = createRafCoalescer<null>(syncLayers);
    syncLayers();
    const offPrimary = primary.sceneStore.subscribe((state, previous) => {
      if (state.layers !== previous.layers) coalescer.schedule(null);
    });
    // The panel's own layer set arrives later than the 3D scope's (its scope
    // builds on its own), and a fold can bring a layer the 3D scope has had
    // for a while: mirror on that side's changes too. A copy it made itself
    // compares equal next time round, so this settles after one pass.
    const offOwn = sceneApi.subscribe((state, previous) => {
      if (state.layers !== previous.layers) coalescer.schedule(null);
    });
    return () => {
      coalescer.cancel();
      offPrimary();
      offOwn();
    };
  }, [primary.sceneStore, sceneApi]);

  useEffect(() => {
    const sync = () => {
      const source = primary.viewerStore.getState();
      const target = viewerApi.getState();
      for (const [dim, index] of Object.entries(source.dimSelections)) target.setDimSelection(dim, index);
      for (const [axis, value] of Object.entries(source.worldSelections)) target.setWorldSelection(axis, value);
      if (target.probeLayerId !== source.probeLayerId) target.setProbeLayerId(source.probeLayerId);
      if (target.dataLayerId !== source.dataLayerId) target.setDataLayerId(source.dataLayerId);
    };
    sync();
    return primary.viewerStore.subscribe((state, previous) => {
      if (
        state.dimSelections !== previous.dimSelections ||
        state.worldSelections !== previous.worldSelections ||
        state.probeLayerId !== previous.probeLayerId ||
        state.dataLayerId !== previous.dataLayerId
      ) {
        sync();
      }
    });
  }, [primary.viewerStore, viewerApi]);

  useEffect(() => {
    const sync = () => {
      const source = primary.modeStore.getState();
      const target = modeApi.getState();
      // The target first: setting it disarms, and the tool below arms again.
      if (target.designTarget !== source.designTarget) target.setDesignTarget(source.designTarget);
      const mode = followerModeOf(source.interactionMode, source.designTarget);
      if (target.interactionMode !== mode) target.setInteractionMode(mode);
      if (target.selectedMaskTool !== source.selectedMaskTool || target.maskTool !== source.maskTool) {
        target.selectMaskTool(source.selectedMaskTool, source.maskTool !== null);
      }
      if (target.handHeld !== source.handHeld) target.setHandHeld(source.handHeld);
      if (target.probeFollowsCursor !== source.probeFollowsCursor) {
        target.setProbeFollowsCursor(source.probeFollowsCursor);
      }
      if (target.cinematic !== source.cinematic) target.setCinematic(source.cinematic);
      if (target.interpolateSlices !== source.interpolateSlices) {
        target.setInterpolateSlices(source.interpolateSlices);
      }
    };
    sync();
    return primary.modeStore.subscribe(sync);
  }, [primary.modeStore, modeApi]);

  return null;
};
