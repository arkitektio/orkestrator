import { describe, expect, it } from "vitest";
import { AgentKind } from "@/rekuest/api/graphql";
import { ALL, scheduleFilters } from "./scheduleFilters";

describe("scheduleFilters", () => {
  it("shows everything with neither filter", () => {
    expect(scheduleFilters(null, null)).toEqual([{}]);
  });
  it("narrows to one side when only one is set", () => {
    expect(scheduleFilters("p1", null)).toEqual([{ agents: ["p1"] }]);
    expect(scheduleFilters(null, ALL)).toEqual([{ agentKinds: [AgentKind.Websocket, AgentKind.Webhook] }]);
  });
  it("adds a person and an app up in one query", () => {
    expect(scheduleFilters("p1", "a1")).toEqual([{ agents: ["p1", "a1"] }]);
  });
  it("needs two queries when a side is a kind", () => {
    expect(scheduleFilters(ALL, "a1")).toEqual([{ agentKinds: [AgentKind.Human] }, { agents: ["a1"] }]);
  });
});
