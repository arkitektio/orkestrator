import { describe, expect, it } from "vitest";
import { byHand, isSpot, roomName, summarizeMove } from "./moves";

const task = (key: string, args: unknown = {}) => ({ action: { key, name: key }, args });

describe("summarizeMove", () => {
  it("reads a place into a slot of a carrier", () => {
    expect(summarizeMove(task("place", { on: "12", slot: "A1", pose: [] }))).toEqual({ kind: "placed", on: "12", slot: "A1", room: null });
  });
  it("reads a place in a room itself", () => {
    expect(summarizeMove(task("place", { room: "room:lab", pose: [] }))).toEqual({ kind: "placed", on: null, slot: null, room: "room:lab" });
  });
  it("reads a route's depart, arrive and failure", () => {
    expect(summarizeMove(task("depart", { mover: "robot", source: "rack.3", target: "stainer.in" }))).toEqual({
      kind: "departed",
      mover: "robot",
      source: "rack.3",
      target: "stainer.in",
    });
    expect(summarizeMove(task("arrive"))).toEqual({ kind: "arrived" });
    expect(summarizeMove(task("unsure", { reason: "dropped" }))).toEqual({ kind: "unsure", reason: "dropped" });
  });
  it("reads a robot's carry, its route by name or by its ends", () => {
    const route = { __identifier: "@rekuest/trajectory", source: "rack.3", target: "stainer.in" };
    expect(summarizeMove(task("carry", { thing: { __identifier: "@rekuest/thing", object: "5" }, route }))).toEqual({
      kind: "carried",
      route: "rack.3 → stainer.in",
    });
    expect(summarizeMove(task("carry", { route: { ...route, handle: "to_stainer" } }))).toEqual({ kind: "carried", route: "to_stainer" });
  });
  it("survives args that are not an object", () => {
    expect(summarizeMove(task("place", null))).toEqual({ kind: "placed", on: null, slot: null, room: null });
  });
});

describe("helpers", () => {
  it("knows a dynamic spot", () => {
    expect(isSpot("spot 3")).toBe(true);
    expect(isSpot("A1")).toBe(false);
    expect(isSpot(null)).toBe(false);
  });
  it("names a room", () => {
    expect(roomName("room:lab-214")).toBe("lab-214");
    expect(roomName("app/x/y")).toBe("app/x/y");
  });
  it("tells a hand move from a workflow's", () => {
    expect(byHand({ id: "1", root: null })).toBe(true);
    expect(byHand({ id: "1", root: { id: "1" } })).toBe(true);
    expect(byHand({ id: "2", root: { id: "1" } })).toBe(false);
  });
});
