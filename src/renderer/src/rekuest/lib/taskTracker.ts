import {
  LogLevel,
  TaskEventChangeFragment,
  TaskEventFragment,
  TaskEventKind,
} from "../api/graphql";
import type { RekuestSession } from "../session/client";
import { followTask, TERMINAL_KINDS } from "../session/follow";
import { toTaskEventChange } from "../session/frames";

/**
 * Callbacks keyed by the client-generated task reference. Components
 * that track an task locally register here BEFORE firing the assign
 * mutation, so the subscription can both deliver events to them and suppress
 * the global toast for that task.
 */
export const registeredCallbacks = new Map<
  string,
  (event: TaskEventFragment) => void
>();

/**
 * Whether a kind ends a task. Drives the callback teardown below and the
 * `finishedAt` write in `taskCache`.
 *
 * `LOST` is terminal and final: the task's agent died while it ran and the
 * server re-runs nothing on its own. A report the agent sends afterwards is
 * kept as a `LATE_REPORT` event beside it and never replaces it — so it is
 * NOT terminal, just an annotation on a task that already ended.
 *
 * A workflow whose agent dies is not lost but resumed: the server puts it back
 * to `QUEUED` and resends it with its journal. That is a non-terminal kind
 * again, so the task simply reads as live until the resumed run ends it.
 *
 * `DENIED` is terminal too: a person refused to let a held child run, so it
 * ended without ever starting.
 *
 * `UNASSIGN` is retained by the server for historical rows only and never
 * written for new tasks; it is left out.
 */
export const isTerminalEvent = (kind: TaskEventKind) =>
  (TERMINAL_KINDS as readonly string[]).includes(kind);

/**
 * What to say for a failed ending that came without a message. A LOST task
 * did not fail — its agent died and the outcome is unknown — so it must not
 * read as "Unknown error".
 */
export const failureFallback = (kind: TaskEventKind | string) =>
  kind === TaskEventKind.Lost
    ? "The agent was lost while the task ran; its outcome is unknown"
    : "Unknown error";

/**
 * A task that can still produce events: not flagged done and not ended by a
 * terminal kind. `CANCELLING` / `INTERRUPTING` are still live — the task has
 * been asked to stop, it has not stopped. The one definition every surface
 * (rail island, status line, reload seed) shares, so none of them disagrees
 * about whether a task is "still working".
 */
export const isTaskLive = (task: {
  isDone?: boolean | null;
  latestEventKind: TaskEventKind;
}) => !task.isDone && !isTerminalEvent(task.latestEventKind);

/**
 * Register a callback for a task reference, BEFORE the assign: its answer
 * starts the following ({@link followTracked}). Returns an unregister function
 * for cleanup (the task's terminal event unregisters by itself).
 */
export const trackTask = (
  reference: string,
  callback: (event: TaskEventFragment) => void,
  options?: { notifyGlobally?: boolean },
): (() => void) => {
  registeredCallbacks.set(reference, callback);
  if (options?.notifyGlobally) globallyNotified.add(reference);
  return () => endTracking(reference);
};

/** What follows a tracked task, by reference. */
const followers = new Map<string, () => void>();

const endTracking = (reference: string) => {
  registeredCallbacks.delete(reference);
  globallyNotified.delete(reference);
  followers.get(reference)?.();
  followers.delete(reference);
};

/**
 * The assign was answered: hand its tracker, if a component registered one,
 * every event of the task off the task's own topic. That topic loses nothing,
 * unlike the `tasks:mine` list, and says after a drop what was missed.
 */
export const followTracked = (session: RekuestSession, task: string, reference: string) => {
  if (!registeredCallbacks.has(reference)) return;
  followers.get(reference)?.();
  followers.set(
    reference,
    followTask(session, task, (event) =>
      deliverToCallback(reference, taskEventChangeToEvent(toTaskEventChange(event), reference)),
    ),
  );
};

/**
 * References whose task wants the rail island ANYWAY.
 *
 * Tracking a task locally normally suppresses the global notification — the
 * component that fired it is showing the progress itself, and two surfaces for
 * one task is noise. That reasoning fails for a tracker inside something that
 * closes: a kabinet install started from the command palette keeps running with
 * its only indicator gone. Such callers opt in, and get both.
 */
const globallyNotified = new Set<string>();

export const isGloballyNotified = (reference: string) =>
  globallyNotified.has(reference);

/**
 * References whose task must never reach the rail island — a surface that
 * fires tasks as its own interaction (a blok button) and shows the outcome
 * itself, if at all. Unlike `registeredCallbacks` this does not end with the
 * task's terminal event: a task that finishes before its `create` payload is
 * hydrated would otherwise slip through. Consumed when the create is handled.
 */
const silencedReferences = new Set<string>();
const MAX_SILENCED = 1000;

export const silenceTask = (reference: string) => {
  if (silencedReferences.size >= MAX_SILENCED) {
    const oldest = silencedReferences.values().next().value;
    if (oldest !== undefined) silencedReferences.delete(oldest);
  }
  silencedReferences.add(reference);
};

/** True (once) if the task was silenced; forgets the reference. */
export const consumeSilenced = (reference: string) =>
  silencedReferences.delete(reference);

/**
 * A task's client-generated reference by its id: an event's delta names its task
 * by id alone, and the cached event carries both.
 */
const idToReference = new Map<string, string>();
const MAX_ID_REFERENCE = 1000;

export const mapReference = (id: string, reference?: string | null) => {
  if (!reference) return;
  if (!idToReference.has(id) && idToReference.size >= MAX_ID_REFERENCE) {
    const oldest = idToReference.keys().next().value;
    if (oldest !== undefined) idToReference.delete(oldest);
  }
  idToReference.set(id, reference);
};

export const referenceForId = (id: string): string | undefined =>
  idToReference.get(id);

/**
 * Hand an event to whoever tracks its task locally. The terminal event is the
 * last one a task produces, so it also ends the tracking.
 */
export const deliverToCallback = (
  reference: string,
  event: TaskEventFragment,
) => {
  const callback = registeredCallbacks.get(reference);
  if (isTerminalEvent(event.kind)) endTracking(reference);
  callback?.(event);
};

/**
 * Synthesize a cache-shaped `TaskEvent` from the thin `TaskEventChange` delta.
 * The immutable event metadata the subscription no longer sends (`name`,
 * `level`, `delegatedTo`) is filled with placeholders — live readers only need
 * `kind`/`progress`/`returns`/`message`/`createdAt`. `reference` is the resolved
 * task reference so callback consumers that match on `event.task.reference`
 * keep working.
 */
export const taskEventChangeToEvent = (
  change: TaskEventChangeFragment,
  reference?: string | null,
): TaskEventFragment => ({
  __typename: "TaskEvent",
  id: change.id,
  taskSeq: change.taskSeq ?? null,
  kind: change.kind,
  level: LogLevel.Info,
  returns: change.returns,
  progress: change.progress,
  reference: reference ?? "",
  createdAt: change.createdAt,
  message: change.message,
  // The journal fields the delta does not carry. `value` it does: a LOST
  // event's `{started, last_progress, effects, reason}` rides on it.
  step: null,
  agentTs: null,
  effect: null,
  key: null,
  value: change.value,
  task: { __typename: "Task", id: change.task, reference: reference ?? null },
  delegatedTo: null,
});

/**
 * Events can arrive over the subscription before their task's `create`
 * payload (and before the task is hydrated into the cache). Buffer the raw
 * changes per task id and flush them once the task exists.
 */
const bufferedEvents: Record<string, TaskEventChangeFragment[]> = {};

// Cap the number of distinct tasks we buffer. A buffer orphans forever if
// its `create` payload never arrives (so takeBufferedEvents is never called), so
// evict the oldest buffer once we exceed this bound.
const MAX_BUFFERED_TASKS = 500;

export const bufferEvent = (
  taskId: string,
  event: TaskEventChangeFragment,
) => {
  if (
    !(taskId in bufferedEvents) &&
    Object.keys(bufferedEvents).length >= MAX_BUFFERED_TASKS
  ) {
    const oldestKey = Object.keys(bufferedEvents)[0];
    if (oldestKey !== undefined) delete bufferedEvents[oldestKey];
  }
  (bufferedEvents[taskId] ??= []).push(event);
};

export const takeBufferedEvents = (
  taskId: string,
): TaskEventChangeFragment[] => {
  const events = bufferedEvents[taskId] || [];
  delete bufferedEvents[taskId];
  return events;
};
