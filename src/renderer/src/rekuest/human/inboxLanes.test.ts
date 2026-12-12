import { describe, expect, it } from "vitest";
import type { InboxTaskFragment } from "../api/graphql";
import { boardOf, cardKindOf, finishOf, laneOf, structuresIn } from "./inboxLanes";

const task = (id: string, over: Partial<InboxTaskFragment> = {}): InboxTaskFragment =>
  ({
    id,
    createdAt: "2026-12-12T10:00:00Z",
    isDone: false,
    latestEventKind: "QUEUED",
    args: {},
    action: { id: "a", key: "todo", name: "Todo", returns: [] },
    implementation: { id: "i", interface: "todo" },
    ...over,
  }) as InboxTaskFragment;

describe("the inbox board", () => {
  it("files a task by whether it was started or finished", () => {
    expect(laneOf(task("1"))).toBe("todo");
    expect(laneOf(task("1", { latestEventKind: "STARTED" as never }))).toBe("doing");
    expect(laneOf(task("1", { latestEventKind: "LOG" as never }))).toBe("doing");
    expect(laneOf(task("1", { latestEventKind: "COMPLETED" as never, isDone: true }))).toBe("done");
  });

  it("moves a task finished since it was read to Done, once", () => {
    const finished = task("2", { isDone: true, latestEventKind: "COMPLETED" as never });
    const board = boardOf([task("1"), finished], [task("h", { latestEventKind: "HELD" as never })], [finished, task("3", { isDone: true })]);
    expect(board.todo.map((t) => t.id)).toEqual(["1"]);
    expect(board.done.map((t) => t.id)).toEqual(["2", "3"]);
    expect(board.approve.map((t) => t.id)).toEqual(["h"]);
  });

  it("draws a person's builtins with their own cards", () => {
    expect(cardKindOf(task("1"))).toBe("todo");
    expect(cardKindOf(task("1", { implementation: { id: "i", interface: "review" } as never }))).toBe("review");
    expect(cardKindOf(task("1", { implementation: { id: "i", interface: "segment" } as never }))).toBe("action");
  });

  it("finishes in place only what asks for nothing, or for one yes/no", () => {
    expect(finishOf(task("1"))).toEqual({ kind: "done" });
    const review = task("1", { action: { id: "a", key: "review", name: "Review", returns: [{ key: "approved", kind: "BOOL" }] } as never });
    expect(finishOf(review)).toEqual({ kind: "yesno", key: "approved" });
    const many = task("1", { action: { id: "a", key: "x", name: "X", returns: [{ key: "a", kind: "INT" }] } as never });
    expect(finishOf(many)).toEqual({ kind: "form" });
    expect(finishOf(task("1", { implementation: { id: "i", interface: "perform" } as never }))).toEqual({ kind: "form" });
  });

  it("finds the structures among the arguments, lists too, once each", () => {
    const image = { __identifier: "@mikro/image", object: "4" };
    expect(structuresIn({ subject: image, others: [image, { __identifier: "@mikro/file", object: 7 }], title: "x" })).toEqual([
      { identifier: "@mikro/image", id: "4" },
      { identifier: "@mikro/file", id: "7" },
    ]);
  });
});
