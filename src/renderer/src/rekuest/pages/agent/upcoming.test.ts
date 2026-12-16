import { describe, expect, it } from "vitest";
import type { ThingBookingFragment } from "../../api/graphql";
import { upcoming } from "./upcoming";

const booking = (id: string, start: string, end: string, isDone = false) =>
  ({ id, start, end, overbooked: false, outsideHours: false, clashes: [], task: { id: `t${id}`, isDone, action: { id: "a", name: "Stain" } } }) as unknown as ThingBookingFragment;

describe("upcoming", () => {
  const now = Date.parse("2026-12-16T12:00:00Z");
  it("merges both ways a thing is booked, once each, soonest first", () => {
    const a = booking("1", "2026-12-18T09:00:00Z", "2026-12-18T10:00:00Z");
    const b = booking("2", "2026-12-17T09:00:00Z", "2026-12-17T10:00:00Z");
    expect(upcoming([[a, b], [a]], now).map((x) => x.id)).toEqual(["2", "1"]);
  });
  it("keeps one still running, drops one over or done", () => {
    const running = booking("1", "2026-12-16T11:00:00Z", "2026-12-16T13:00:00Z");
    const over = booking("2", "2026-12-15T09:00:00Z", "2026-12-15T10:00:00Z");
    const done = booking("3", "2026-12-17T09:00:00Z", "2026-12-17T10:00:00Z", true);
    expect(upcoming([[running, over, done], undefined], now).map((x) => x.id)).toEqual(["1"]);
  });
});
