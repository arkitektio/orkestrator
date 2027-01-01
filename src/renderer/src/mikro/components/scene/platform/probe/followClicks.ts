import type { StoreApi } from "zustand/vanilla";

import type { PressLedger } from "../input/pressLedger";
import type { ModeState } from "../stores/modeStore";
import type { ViewerState } from "../stores/viewerStore";
import { PROBE_WAIT_MS, createProbePinGate } from "./probePinGate";
import type { ProbeResult } from "./probeTypes";

/**
 * Hear what the user CLICKED on in PROBE mode, once per click.
 *
 * `probedCoordinate` is not that: the layers publish their click probe when the
 * button goes DOWN, whichever button and whether or not a drag follows, and a
 * mesh or a network publishes it a second time once the object has a name. The
 * gate (`probePinGate.ts`) sorts it out against the scene's presses; everyone
 * who acts on a click listens here and not to the store.
 */
export const followClicks = ({
  viewerStore,
  modeStore,
  ledger,
  onClick,
  onRefresh,
}: {
  viewerStore: StoreApi<ViewerState>;
  modeStore: StoreApi<ModeState>;
  ledger: PressLedger;
  onClick: (probe: ProbeResult) => void;
  /** A click already told, published again (its object now has a name). */
  onRefresh?: (probe: ProbeResult) => void;
}): (() => void) => {
  const gate = createProbePinGate({
    now: () => performance.now(),
    probing: () => modeStore.getState().interactionMode === "PROBE",
    pin: onClick,
    refresh: onRefresh ?? (() => undefined),
  });

  let last = viewerStore.getState().probedCoordinate;
  const unsubscribe = viewerStore.subscribe((state) => {
    if (state.probedCoordinate === last) return;
    last = state.probedCoordinate;
    gate.probe(last);
  });
  // The ledger, not the window: it has already said whose the press is (Space +
  // left button pans), and it ends EVERY press, the drag, the cancelled pointer
  // and the release that landed elsewhere included.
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
};
