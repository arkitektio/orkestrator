// @vitest-environment jsdom
// (the generated rekuest API module reads `window` on import)
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TaskEventChangeFragment, TaskEventKind } from "../api/graphql";
import type { RekuestSession, TopicListener } from "../session/client";
import type { WireTaskEvent } from "../session/frames";
import {
  deliverToCallback,
  followTracked,
  isTaskLive,
  isTerminalEvent,
  registeredCallbacks,
  taskEventChangeToEvent,
  trackTask,
} from "./taskTracker";

let seq = 0;
const change = (task: string, kind: TaskEventKind): TaskEventChangeFragment => ({
  __typename: "TaskEventChange",
  id: `e${++seq}`,
  task,
  kind,
  message: null,
  progress: null,
  returns: null,
  createdAt: "2026-09-17T00:00:00Z",
});

beforeEach(() => {
  registeredCallbacks.clear();
});

describe("LOST", () => {
  it("ends a task: its agent died and nothing re-runs it", () => {
    expect(isTerminalEvent(TaskEventKind.Lost)).toBe(true);
    expect(
      isTaskLive({ isDone: false, latestEventKind: TaskEventKind.Lost }),
    ).toBe(false);
  });

  it("but a late report after it is only an annotation", () => {
    expect(isTerminalEvent(TaskEventKind.LateReport)).toBe(false);
  });

  it("ends the local tracking like any other terminal event", () => {
    const callback = vi.fn();
    trackTask("ref-lost", callback);
    deliverToCallback(
      "ref-lost",
      taskEventChangeToEvent(change("l", TaskEventKind.Lost), "ref-lost"),
    );
    expect(callback).toHaveBeenCalledOnce();
    expect(registeredCallbacks.has("ref-lost")).toBe(false);
  });
});

describe("delivering task events to a local tracker", () => {
  it("ends the tracking on the terminal event", () => {
    const callback = vi.fn();
    trackTask("ref-a", callback);

    deliverToCallback("ref-a", taskEventChangeToEvent(change("a", TaskEventKind.Progress), "ref-a"));
    expect(registeredCallbacks.has("ref-a")).toBe(true);

    deliverToCallback("ref-a", taskEventChangeToEvent(change("a", TaskEventKind.Completed), "ref-a"));
    expect(callback).toHaveBeenCalledTimes(2);
    expect(registeredCallbacks.has("ref-a")).toBe(false);
  });
});

describe("following a tracked task", () => {
  const wire = (id: string, kind: string, seq: number): WireTaskEvent => ({
    id,
    task: "42",
    kind,
    created_at: "2026-09-17T00:00:00Z",
    task_seq: seq,
  });

  const fakeSession = () => {
    const listeners: TopicListener[] = [];
    const left = vi.fn();
    const watch = vi.fn((_topic: string, listener: TopicListener) => {
      listeners.push(listener);
      return left;
    });
    return { session: { watch } as unknown as RekuestSession, watch, listeners, left };
  };

  it("hands over what happened before it, each event once, until the task ends", () => {
    const { session, watch, listeners, left } = fakeSession();
    const seen: string[] = [];
    trackTask("ref-f", (event) => seen.push(`${event.kind}:${event.task.reference}`));
    followTracked(session, "42", "ref-f");
    expect(watch.mock.calls[0][0]).toBe("task:42");

    const [topic] = listeners;
    topic.onResync?.({ task: null, events: [wire("1", "STARTED", 1)], task_seq: 1 }, "new");
    topic.onData(wire("2", "YIELD", 2));
    // Back after a drop, too long for a replay: sent whole, its end included.
    topic.onResync?.(
      { task: null, events: [wire("1", "STARTED", 1), wire("2", "YIELD", 2), wire("3", "COMPLETED", 3)], task_seq: 3 },
      "session_expired",
    );

    expect(seen).toEqual(["STARTED:ref-f", "YIELD:ref-f", "COMPLETED:ref-f"]);
    expect(registeredCallbacks.has("ref-f")).toBe(false);
    expect(left).toHaveBeenCalledOnce();
  });

  it("ends for a task that is over though none of its events says so", () => {
    const { session, listeners } = fakeSession();
    const seen: string[] = [];
    trackTask("ref-g", (event) => seen.push(event.kind));
    followTracked(session, "42", "ref-g");
    listeners[0].onResync?.(
      { task: { id: "42", is_done: true, latest_event_kind: "FAILED", updated_at: "2026-09-17T00:00:00Z" }, events: [] },
      "new",
    );
    expect(seen).toEqual(["FAILED"]);
  });

  it("stops when its component leaves, and follows nothing nobody tracks", () => {
    const { session, watch, left } = fakeSession();
    followTracked(session, "42", "ref-nobody");
    expect(watch).not.toHaveBeenCalled();
    const untrack = trackTask("ref-h", () => {});
    followTracked(session, "42", "ref-h");
    untrack();
    expect(left).toHaveBeenCalledOnce();
  });
});
