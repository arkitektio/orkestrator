import { describe, expect, it } from "vitest";

import { TaskEventKind } from "@/rekuest/api/graphql";

import { type RoomTurn, turnMessage, turnsToAdopt, turnSteps } from "./roomTurns";

const at = (second: number) => `2027-01-01T10:00:${String(second).padStart(2, "0")}Z`;
const said = (second: number, message: string, kind = TaskEventKind.Progress) =>
  ({ id: `e${second}`, kind, message, createdAt: at(second) }) as RoomTurn["events"][number];
const call = (second: number, name: string) =>
  ({ id: `c${second}`, createdAt: at(second), action: { name } }) as RoomTurn["children"][number];

describe("turnSteps", () => {
  it("puts calls under what was said before them, whatever order the cache has them in", () => {
    const steps = turnSteps({
      events: [
        said(9, "Thinking"),
        said(7, "", TaskEventKind.Held),
        said(5, "Moving the stage"),
        said(3, "Thinking"),
        said(2, "Looking for actions"),
        said(1, "Thinking"),
      ],
      children: [call(8, "snap"), call(6, "move")],
    });
    expect(steps.map((step) => [step.text, step.calls.map((each) => each.action.name)])).toEqual([
      ["Thinking", []],
      ["Looking for actions", []],
      ["Moving the stage", ["move", "snap"]],
    ]);
  });
});

describe("turnMessage", () => {
  const args = { message: { __identifier: "@alpaka/message", object: "24" }, model: "47" };
  it("is the answer, or the question while there is none", () => {
    expect(turnMessage({ args, latestReturns: { return0: { __identifier: "@alpaka/message", object: "25" } } })).toBe("25");
    expect(turnMessage({ args, latestReturns: null })).toBe("24");
  });
});

describe("turnsToAdopt", () => {
  const turn = (over: object) =>
    ({
      id: "1",
      reference: "r1",
      isDone: false,
      latestEventKind: TaskEventKind.Held,
      caller: { user: { sub: "me" } },
      ...over,
    }) as RoomTurn;
  it("takes the user's own live runs the chat does not follow", () => {
    expect(turnsToAdopt([turn({})], "me", new Set())).toHaveLength(1);
    expect(turnsToAdopt([turn({})], "me", new Set(["r1"]))).toHaveLength(0);
    expect(turnsToAdopt([turn({})], "someone else", new Set())).toHaveLength(0);
    expect(turnsToAdopt([turn({ isDone: true })], "me", new Set())).toHaveLength(0);
  });
});
