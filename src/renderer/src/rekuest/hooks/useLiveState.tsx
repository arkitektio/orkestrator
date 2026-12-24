import { useCallback, useSyncExternalStore } from "react";
import type { RekuestSession } from "../session/client";
import {
  materialize,
  toStatePatchEvent,
  toStateSnapshotEvent,
  type StatesSnapshot,
  type WirePatch,
} from "../session/frames";
import { useRekuestSession } from "../session/hooks";
import { createLiveStateStore, EMPTY_LIVE_STATE } from "./liveStateStore";

/**
 * One subscription per `(agentID, interface)` shared by every consumer, patches
 * coalesced to one publish per animation frame (`./liveStateStore.ts`), over the
 * window's caller session: the state's snapshot (its newest checkpoint with the
 * patches after it applied), then each patch; a resume replays the patches missed.
 */
const agentLiveStateStore = createLiveStateStore<RekuestSession>({
  subscribe: (session, variables, handlers) =>
    session.watch(`state:${variables.agentID}/${variables.interface}`, {
      onData: (item) => {
        const patch = toStatePatchEvent(item as WirePatch);
        handlers.next({
          __typename: "StatePatchEvent",
          ops: patch.ops,
          globalRevision: patch.globalRevision,
        });
      },
      onResync: (snapshot) => {
        const event = toStateSnapshotEvent(snapshot as StatesSnapshot, variables.interface);
        handlers.next({
          __typename: "StateSnapshotEvent",
          value: event?.value ?? null,
          globalRevision: event?.globalRevision ?? 0,
        });
      },
      onRefused: (error) => handlers.error(new Error(error)),
    }),
});

export const useAgentLiveState = ({
  agentID,
  stateInterface,
  skip,
}: {
  agentID?: string;
  stateInterface?: string;
  skip?: boolean;
}) => {
  const session = useRekuestSession();
  const active = !skip && !!agentID && !!stateInterface;

  const subscribe = useCallback(
    (onStoreChange: () => void) => {
      if (!active) return () => {};
      return agentLiveStateStore.acquire(
        session,
        agentID as string,
        stateInterface as string,
        onStoreChange,
      );
    },
    [active, session, agentID, stateInterface],
  );
  const getSnapshot = useCallback(
    () =>
      active
        ? agentLiveStateStore.getSnapshot(agentID as string, stateInterface as string)
        : EMPTY_LIVE_STATE,
    [active, agentID, stateInterface],
  );

  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  return {
    value: snapshot.value,
    revision: snapshot.revision,
  };
}


/** The name `agentStatesStore` holds an agent's states under: it follows all of them. */
const ALL_STATES = "*";

/**
 * All of an agent's states, by state id (`states:<agent>`), one watch per agent, patches
 * coalesced as above.
 */
const agentStatesStore = createLiveStateStore<RekuestSession>({
  subscribe: (session, variables, handlers) => {
    const known = new Set<string>();
    return session.watch(`states:${variables.agentID}`, {
      onData: (item) => {
        const patch = item as WirePatch;
        const state = String(patch.state);
        const ops = patch.ops.map((op) => ({ ...op, path: `/${state}${op.path}` }));
        // A state the agent had not reported when the snapshot was taken.
        if (!known.has(state)) ops.unshift({ op: "add", path: `/${state}`, value: {} });
        known.add(state);
        handlers.next({ __typename: "StatePatchEvent", ops, globalRevision: patch.global_rev });
      },
      onResync: (snapshot) => {
        const states = snapshot as StatesSnapshot;
        const value: Record<string, unknown> = {};
        known.clear();
        for (const state of Object.values(states.states)) {
          known.add(String(state.state));
          value[String(state.state)] = materialize(state.value);
        }
        handlers.next({ __typename: "StateSnapshotEvent", value, globalRevision: states.global_rev });
      },
      onRefused: (error) => handlers.error(new Error(error)),
    });
  },
});

export const useAgentStates = ({ agentID }: { agentID: string }) => {
  const session = useRekuestSession();
  const subscribe = useCallback(
    (onStoreChange: () => void) =>
      agentID ? agentStatesStore.acquire(session, agentID, ALL_STATES, onStoreChange) : () => {},
    [session, agentID],
  );
  const getSnapshot = useCallback(() => agentStatesStore.getSnapshot(agentID, ALL_STATES), [agentID]);
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return {
    value: snapshot.value as Record<string, Record<string, unknown>> | null,
    revision: snapshot.revision,
  };
};
