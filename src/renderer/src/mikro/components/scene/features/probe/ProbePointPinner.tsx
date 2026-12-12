import { useEffect } from "react";
import { PROBE_WAIT_MS, createProbePinGate } from "../../platform/probe/probePinGate";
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
 * decides (`platform/probe/probePinGate.ts`), and resolves what the point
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

    const gate = createProbePinGate({
      now: () => performance.now(),
      probing: () => modeStore.getState().interactionMode === "PROBE",
      pin,
      refresh,
    });

    let last = viewerStore.getState().probedCoordinate;
    const unsubscribe = viewerStore.subscribe((state) => {
      if (state.probedCoordinate === last) return;
      last = state.probedCoordinate;
      gate.probe(last);
    });

    // The press and its end come from the scene's ledger
    // (`platform/input/pressLedger.ts`), not from the window: it has already
    // said whose the press is (Space + left button pans, and a press of the
    // hand never pins), and it ends EVERY press — the drag, the cancelled
    // pointer and the release that landed elsewhere included, none of which
    // the browser follows with a `click`.
    const stopDown = ledger.onDown((press) =>
      gate.pressDown({ pins: press.button === 0 && press.owner === "tool" && !press.shift }),
    );
    const stopEnd = ledger.onEnd((end) =>
      gate.pressEnd({
        click: end.click,
        // A click on data still loading waits for it (`BrickVolumeLayer`):
        // its probe arrives when the bricks do, and is still this click's.
        lateMs: viewerStore.getState().loadingClick ? PROBE_WAIT_MS + 200 : undefined,
      }),
    );
    return () => {
      unsubscribe();
      stopDown();
      stopEnd();
    };
  }, [viewerStore, sceneStore, modeStore, brickStore, ledger]);

  return null;
}
