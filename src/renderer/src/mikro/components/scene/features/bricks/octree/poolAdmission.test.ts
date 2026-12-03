import { describe, expect, it } from "vitest";
import { ADMITTED_STICKINESS, admitPools, type AdmissionCandidate } from "./poolAdmission";

const pool = (poolKey: string, over: Partial<AdmissionCandidate> = {}): AdmissionCandidate => ({
  poolKey,
  floorBytes: 100,
  screenPx: 100,
  centreDistance: 0,
  admittedBefore: false,
  ...over,
});

const admitted = (candidates: AdmissionCandidate[], budget: number) =>
  [...admitPools(candidates, budget)].sort();

describe("admitPools", () => {
  it("admits everything when the floors fit: most scenes defer nothing", () => {
    expect(admitted([pool("a"), pool("b"), pool("c")], 300)).toEqual(["a", "b", "c"]);
  });

  it("admits the biggest on screen first while the floors fit", () => {
    const candidates = [
      pool("small", { screenPx: 20 }),
      pool("big", { screenPx: 400 }),
      pool("mid", { screenPx: 90 }),
    ];
    expect(admitted(candidates, 200)).toEqual(["big", "mid"]);
  });

  it("breaks a tie by distance from the view's centre (a plate's wells are one size)", () => {
    const candidates = [
      pool("edge", { centreDistance: 0.9 }),
      pool("middle", { centreDistance: 0.05 }),
      pool("between", { centreDistance: 0.4 }),
    ];
    expect(admitted(candidates, 200)).toEqual(["between", "middle"]);
  });

  it("keeps an admitted pool through a small change in ranking", () => {
    const candidates = [
      pool("was-in", { screenPx: 100, admittedBefore: true }),
      pool("slightly-bigger", { screenPx: 100 * (ADMITTED_STICKINESS - 0.1) }),
    ];
    expect(admitted(candidates, 100)).toEqual(["was-in"]);
  });

  it("skips one that does not fit and goes on to a smaller floor", () => {
    const candidates = [
      pool("first", { screenPx: 300, floorBytes: 60 }),
      pool("too-big", { screenPx: 200, floorBytes: 80 }),
      pool("fits", { screenPx: 100, floorBytes: 30 }),
    ];
    expect(admitted(candidates, 100)).toEqual(["first", "fits"]);
  });

  it("always admits the first, and ranks not-yet-measured ones before any size", () => {
    expect(admitted([pool("huge", { floorBytes: 500 })], 100)).toEqual(["huge"]);
    const candidates = [
      pool("measured", { screenPx: 1e6 }),
      pool("unmeasured", { screenPx: Number.POSITIVE_INFINITY }),
    ];
    expect(admitted(candidates, 100)).toEqual(["unmeasured"]);
  });
});
