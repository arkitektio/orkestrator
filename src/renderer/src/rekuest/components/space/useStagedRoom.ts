import { reportError } from "@/core/notify";
import { useTabCloseGuard } from "@/core/tabs/closeGuard";
import { useLatestRef } from "@/core/util/hooks/useLatestRef";
import * as React from "react";
import type { SpaceFragment, SpacePlacementFragment } from "../../api/graphql";
import { type StagedEdits, applyEdits, changedAgents, isEmpty, savePlan, settle, without } from "./stagedEdits";
import { type StageState, useStageStore, useStageStoreApi } from "./stageStore";
import { useSetRange } from "./useBodies";
import { useRoomPlacing } from "./useRoomPlacing";

/** The room as the stage and its sidebar draw it: as the server has it (live), with what was staged laid over it. */
export const useStagedSpace = (space: SpaceFragment): SpaceFragment => {
  const edits = useStageStore((state) => state.edits);
  return React.useMemo(() => {
    const placements = applyEdits(space.placements, edits);
    return placements === space.placements ? space : { ...space, placements };
  }, [space, edits]);
};

/** How many things have staged edits: what the Save bar counts. */
export const useStagedCount = () => {
  const edits = useStageStore((state) => state.edits);
  return React.useMemo(() => changedAgents(edits).size, [edits]);
};

/** The save under way for a stage, so a second ask (Save pressed while auto-save runs) waits for it. */
const inFlight = new WeakMap<object, Promise<boolean>>();

/**
 * Save: write every staged edit, one after another (`savePlan`'s order), letting go of each
 * as it went through, so a failure leaves on the stage only what was not kept. Then every
 * thing put down by hand gets its move in its history, as a robot's move is. Resolves true
 * once nothing is left unsaved (also when nothing was), false when a write failed.
 */
export const useSaveStaged = (space: SpaceFragment, room: string) => {
  const store = useStageStoreApi();
  const { place, record, takeOut, resize } = useRoomPlacing(space.id, room);
  const setRange = useSetRange();
  const server = React.useRef(space.placements);
  server.current = space.placements;

  const write = React.useCallback(async (): Promise<boolean> => {
    const state = store.getState();
    if (isEmpty(state.edits)) return true;
    const { steps, covers } = savePlan(server.current, state.edits);
    state.setSaving(true);
    const moved: SpacePlacementFragment[] = [];
    try {
      for (const step of steps) {
        if (step.kind === "resize") await resize(step.agent, step.extent);
        else if (step.kind === "range") await setRange(step.agent, step.floor);
        else if (step.kind === "takeOut") await takeOut(step.agent);
        else {
          const saved = await place(step.agent, step.placement.affineMatrix as number[][], step.placement.role, step.seat);
          if (saved) moved.push(saved);
        }
        store.getState().stage((edits: StagedEdits) => settle(edits, step));
      }
      store.getState().stage((edits) => without(edits, covers));
    } catch (error) {
      reportError(error, "Couldn't save the room");
      return false;
    } finally {
      store.getState().setSaving(false);
    }
    const kept = await Promise.allSettled(moved.map((placement) => record(placement)));
    const failed = kept.filter((result) => result.status === "rejected");
    // One summary, not a toast per thing.
    if (failed.length > 0) reportError((failed[0] as PromiseRejectedResult).reason, failed.length === 1 ? "Couldn't keep a move in its history" : `Couldn't keep ${failed.length} moves in their history`);
    return true;
  }, [place, record, resize, setRange, store, takeOut]);

  return React.useCallback((): Promise<boolean> => {
    const running = inFlight.get(store);
    if (running) return running;
    const saving = write().finally(() => inFlight.delete(store));
    inFlight.set(store, saving);
    return saving;
  }, [store, write]);
};

const unsavedSentence = (count: number) =>
  `${count} ${count === 1 ? "thing" : "things"} changed on the stage ${count === 1 ? "is" : "are"} not saved.`;

/**
 * What keeps staged edits from being lost: the tab does not close unasked while any are
 * unsaved (or saves first, with auto-save), and with auto-save on they are saved whenever the
 * stage is left: its tab hidden (`visible` false), the window blurred, or the page left.
 */
export const useStageSaving = (server: SpaceFragment, room: string, visible: boolean) => {
  const store = useStageStoreApi();
  const save = useSaveStaged(server, room);
  const count = useStagedCount();
  const autoSave = useStageStore((state) => state.autoSave);
  useTabCloseGuard(count > 0 ? { description: unsavedSentence(count), save, autoSave, discard: () => store.getState().discard() } : null);

  const latest = useLatestRef(save);
  React.useEffect(() => {
    const unsaved = (state: StageState) => state.autoSave && !isEmpty(state.edits);
    const leave = () => {
      if (unsaved(store.getState())) void latest.current();
    };
    const hidden = () => {
      if (document.visibilityState === "hidden") leave();
    };
    window.addEventListener("blur", leave);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("blur", leave);
      document.removeEventListener("visibilitychange", hidden);
      // The page left (or the tab closed): its staged edits would go with it.
      leave();
    };
  }, [store, latest]);

  // Another tab shown over this one.
  const wasVisible = React.useRef(visible);
  React.useEffect(() => {
    if (wasVisible.current && !visible && store.getState().autoSave && !isEmpty(store.getState().edits)) void latest.current();
    wasVisible.current = visible;
  }, [visible, store, latest]);
};
