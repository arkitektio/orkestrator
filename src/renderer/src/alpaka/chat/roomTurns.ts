import { useEffect, useMemo, useState } from "react";

import { type RoomTurnFragment, TaskEventKind, useRoomTurnsQuery } from "@/rekuest/api/graphql";
import { isTaskLive } from "@/rekuest/lib/taskTracker";

/**
 * A room's turns: the replyer runs on its messages, as the tasks themselves
 * tell it. Nothing of this is kept by the room, so what a replyer did is there
 * for everyone and after a reload, like the task is.
 */
export type RoomTurn = RoomTurnFragment;
export type TurnCall = RoomTurn["children"][number];

/** Something the replyer said it was doing, and the calls it made for it. */
export type TurnStep = { key: string; text: string | null; calls: TurnCall[] };

const MESSAGE = "@alpaka/message";

/** How long the turns wait for more to happen before they are read again. */
const SETTLE_MS = 400;

const messageIn = (values: unknown): string | null => {
  if (values === null || typeof values !== "object") return null;
  for (const value of Object.values(values)) {
    if (value?.__identifier === MESSAGE && value.object != null) return String(value.object);
  }
  return null;
};

/** The message a turn answered with, else (stopped, failed, still at it) the one it was given. */
export const turnMessage = (turn: Pick<RoomTurn, "args" | "latestReturns">): string | null =>
  messageIn(turn.latestReturns) ?? messageIn(turn.args);

/** The turns of each message, oldest first. */
export const turnsByMessage = (turns: readonly RoomTurn[]): Map<string, RoomTurn[]> => {
  const byMessage = new Map<string, RoomTurn[]>();
  for (const turn of [...turns].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    const message = turnMessage(turn);
    if (message) byMessage.set(message, [...(byMessage.get(message) ?? []), turn]);
  }
  return byMessage;
};

/**
 * What a turn did, in order: each thing it said, with the calls made until the
 * next. A phrase it keeps coming back to ("Thinking") counts once, unless calls
 * belong to it. Sorted and filtered here too: the cache adds live events of any
 * kind to the list, newest first.
 */
export const turnSteps = (turn: Pick<RoomTurn, "events" | "children">): TurnStep[] => {
  const said = turn.events.flatMap((event) =>
    event.kind === TaskEventKind.Progress && event.message
      ? [{ at: event.createdAt, key: event.id, text: event.message, call: null }]
      : [],
  );
  const called = turn.children.map((call) => ({ at: call.createdAt, key: call.id, text: null, call }));
  const steps: TurnStep[] = [];
  for (const { key, text, call } of [...said, ...called].sort((a, b) => a.at.localeCompare(b.at))) {
    const last = steps.at(-1);
    if (!call) {
      if (last?.text !== text) steps.push({ key, text, calls: [] });
    } else if (last) last.calls.push(call);
    else steps.push({ key, text: null, calls: [call] });
  }
  return steps.filter(
    (step, index) => step.calls.length > 0 || steps.findIndex((other) => other.text === step.text) === index,
  );
};

/** Turns of this user that are still at it and that this chat does not follow yet. */
export const turnsToAdopt = (
  turns: readonly RoomTurn[],
  userId: string | null,
  followed: ReadonlySet<string>,
) =>
  turns.filter(
    (turn) =>
      isTaskLive(turn) &&
      userId !== null &&
      turn.caller?.user?.sub === userId &&
      !followed.has(turn.id) &&
      !(turn.reference && followed.has(turn.reference)),
  );

/**
 * The turns of the messages shown. Read again when `pulse` changes (a run the
 * chat follows said something) and when a message comes; there is no polling.
 */
export const useRoomTurns = (messages: readonly { id: string }[], pulse: string): readonly RoomTurn[] => {
  const key = useMemo(() => messages.map((message) => message.id).sort().join(" "), [messages]);
  const variables = useMemo(
    () => ({ messages: key ? key.split(" ").map((id) => `${MESSAGE}:${id}`) : [] }),
    [key],
  );
  const { data, previousData, refetch } = useRoomTurnsQuery({
    variables,
    skip: !key,
    fetchPolicy: "cache-and-network",
  });

  const [seen, setSeen] = useState(pulse);
  useEffect(() => {
    if (!key || seen === pulse) return undefined;
    const timer = setTimeout(() => {
      setSeen(pulse);
      // What is shown stays when a read fails; the next pulse reads again.
      refetch().catch(() => undefined);
    }, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [key, pulse, seen, refetch]);

  return (key && (data ?? previousData)?.tasks) || NO_TURNS;
};

const NO_TURNS: readonly RoomTurn[] = [];
