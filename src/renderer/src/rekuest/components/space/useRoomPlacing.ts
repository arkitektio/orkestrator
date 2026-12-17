import * as React from "react";
import {
  AgentKind,
  SpaceDocument,
  type SpacePlacementFragment,
  ThingsDocument,
  useResetPlacementMutation,
  useSavePlacementMutation,
  useUpdateThingMutation,
} from "../../api/graphql";
import { useAssign } from "../../hooks/useAssign";
import { isAffine } from "./stageMath";

/** The role a thing is kept under when put down by hand, as its `place` builtin keeps it. */
export const PLACE_ROLE = "place";

/** How a thing sits: in a slot (`slot`, its pose from the slot's origin), put down on a thing with dynamic slots (`on`), or in the room. */
export type SeatInput = { on?: string; slot?: string };

const IDENTITY = [
  [1, 0, 0, 0],
  [0, 1, 0, 0],
  [0, 0, 1, 0],
  [0, 0, 0, 1],
];

/**
 * The `place` builtin's args for where a placement is now: in its slot of what carries it
 * (its pose from the slot's origin), or standing in `room` itself at its pose. Null when it
 * has no position yet.
 */
export const placeArgs = (placement: Pick<SpacePlacementFragment, "affineMatrix" | "on" | "slot">, room: string): Record<string, unknown> | null => {
  if (placement.on && placement.slot) {
    return { on: placement.on.id, slot: placement.slot.name, pose: isAffine(placement.affineMatrix) ? placement.affineMatrix : IDENTITY };
  }
  if (!isAffine(placement.affineMatrix)) return null;
  return { room, pose: placement.affineMatrix };
};

/** What a placement's whereabouts are, to tell whether a hand move changed them. */
export const whereaboutsOf = (placement: Pick<SpacePlacementFragment, "affineMatrix" | "on" | "slot"> | undefined): string =>
  placement ? JSON.stringify([placement.on?.id ?? null, placement.slot?.id ?? null, placement.affineMatrix ?? null]) : "";

/**
 * Putting agents down in one room, and taking them out. The server keeps every agent in one
 * room at a time (put down here, it leaves every other room) and takes what sits on a thing
 * out with it.
 *
 * A hand move is written live (`place`, so the stage follows every drag and nudge) and kept
 * in the thing's history once it is done (`record`): a `place` task on the thing, as a robot's
 * move is, so a thing's moves are its tasks.
 */
export const useRoomPlacing = (spaceId: string, room: string) => {
  const refetchQueries = React.useMemo(() => [{ query: SpaceDocument, variables: { id: spaceId } }, ThingsDocument], [spaceId]);
  const [save] = useSavePlacementMutation({ refetchQueries, awaitRefetchQueries: true });
  const [reset] = useResetPlacementMutation({ refetchQueries });
  const [updateThing] = useUpdateThingMutation();
  const { assign } = useAssign();

  const place = React.useCallback(
    async (agent: string, pose: number[][], role?: string | null, seat: SeatInput = {}) => {
      const { data } = await save({ variables: { input: { room, agent, role: role || PLACE_ROLE, affineMatrix: pose, on: seat.on, slot: seat.slot } } });
      return data?.savePlacement ?? null;
    },
    [room, save],
  );

  /** Keep a hand move in the thing's history: a `place` task saying where it is now. Only things have one. */
  const record = React.useCallback(
    async (placement: Pick<SpacePlacementFragment, "affineMatrix" | "on" | "slot" | "agent">) => {
      if (placement.agent.kind !== AgentKind.Thing) return;
      const args = placeArgs(placement, room);
      if (!args) return;
      await assign({ agent: placement.agent.id, interface: "place", args, capture: false });
    },
    [assign, room],
  );

  const takeOut = React.useCallback(
    async (agent: string) => {
      await reset({ variables: { input: { room, agent } } });
    },
    [reset, room],
  );

  /** Give a thing a size (its box), kept for everyone. One without a size cannot be put in a room. */
  const resize = React.useCallback(
    async (agent: string, extent: readonly number[]) => {
      await updateThing({ variables: { input: { agent, extent: [...extent] } } });
    },
    [updateThing],
  );

  return { place, record, takeOut, resize };
};
