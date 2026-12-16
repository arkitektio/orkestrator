import { describe, expect, it } from "vitest";
import { TaskEventKind } from "../../api/graphql";
import { taskState } from "./personTasks";

const now = Date.parse("2026-12-16T12:00:00Z");
const task = (latestEventKind: TaskEventKind, isDone = false, notBefore: string | null = null) => ({ latestEventKind, isDone, notBefore });

describe("taskState", () => {
  it("tells how a task ended", () => {
    expect(taskState(task(TaskEventKind.Completed, true), now).label).toBe("Done");
    expect(taskState(task(TaskEventKind.Failed, true), now)).toEqual({ label: "Failed", tone: "bad" });
    expect(taskState(task(TaskEventKind.Cancelled, true), now).label).toBe("Cancelled");
  });
  it("tells a planned task from one waiting for them", () => {
    expect(taskState(task(TaskEventKind.Queued, false, "2026-12-17T09:00:00Z"), now).label).toBe("Planned");
    expect(taskState(task(TaskEventKind.Queued, false, "2026-12-15T09:00:00Z"), now).label).toBe("Not started");
    expect(taskState(task(TaskEventKind.Held), now).label).toBe("Waits for an answer");
    expect(taskState(task(TaskEventKind.Progress), now).label).toBe("Under way");
  });
});
