import { TaskEventKind } from "../../api/graphql";

/** How far a task on a person's page got, as one word or two, and whether it went wrong. */
export type TaskState = { label: string; tone: "muted" | "active" | "bad" | "done" };

const BAD = new Set([TaskEventKind.Failed, TaskEventKind.Critical, TaskEventKind.Denied, TaskEventKind.Lost]);
const STOPPED = new Set([TaskEventKind.Cancelled, TaskEventKind.Interrupted]);

/** A task's state for a person's page: planned (for a later time), waiting for them, under way, or how it ended. */
export const taskState = (task: { isDone: boolean; latestEventKind: TaskEventKind; notBefore?: string | null }, now: number): TaskState => {
  if (BAD.has(task.latestEventKind)) return { label: "Failed", tone: "bad" };
  if (STOPPED.has(task.latestEventKind)) return { label: "Cancelled", tone: "muted" };
  if (task.isDone) return { label: "Done", tone: "done" };
  if (task.notBefore && Date.parse(task.notBefore) > now) return { label: "Planned", tone: "muted" };
  if (task.latestEventKind === TaskEventKind.Held) return { label: "Waits for an answer", tone: "active" };
  if (task.latestEventKind === TaskEventKind.Queued || task.latestEventKind === TaskEventKind.Bound) return { label: "Not started", tone: "active" };
  if (task.latestEventKind === TaskEventKind.Paused) return { label: "Paused", tone: "muted" };
  return { label: "Under way", tone: "active" };
};
