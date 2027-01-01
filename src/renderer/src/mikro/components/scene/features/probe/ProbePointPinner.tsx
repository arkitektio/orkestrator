import { useEffect } from "react";
import { followClicks } from "../../platform/probe/followClicks";
import { usePressLedger } from "../../platform/input/sceneInput";
import { useModeStoreApi } from "../../platform/stores/modeStore";
import { useSceneStoreApi } from "../../platform/stores/sceneStore";
import { useViewerStoreApi } from "../../platform/stores/viewerStore";
import { useBrickStoreApi } from "../bricks/store/brickSlice";
import { createProbePinning } from "./probePinning";

/**
 * Turns a click in PROBE mode (toolbar, or holding P) into a probe point.
 *
 * Headless, and the ONE place a probe becomes a point. The layers publish
 * their click probe on pointer DOWN — any button, before anyone knows whether
 * a drag follows — so pinning in the emitters would drop a point at the start
 * of every right-drag orbit. The emitters stay as they are; this feeds the
 * probes they publish and the scene's presses to the gate that
 * decides (`platform/probe/followClicks.ts`), and resolves what the point
 * keeps: every visible layer's reading at the click and where each one's
 * attribute plans are asked.
 */
export function ProbePointPinner() {
  const viewerStore = useViewerStoreApi();
  const sceneStore = useSceneStoreApi();
  const modeStore = useModeStoreApi();
  const brickStore = useBrickStoreApi();
  const ledger = usePressLedger();

  useEffect(() => {
    const { pin, refresh } = createProbePinning({ viewerStore, sceneStore, modeStore, brickStore });

    return followClicks({ viewerStore, modeStore, ledger, onClick: pin, onRefresh: refresh });
  }, [viewerStore, sceneStore, modeStore, brickStore, ledger]);

  return null;
}
