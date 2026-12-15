import { describe, expect, it } from "vitest";
import { dateKey, dateOfKey, dragSpan, placeInColumns, stepAnchor, viewDays, viewHolds } from "./calendarView";

const local = (year: number, month: number, day: number, hours = 0, minutes = 0) => new Date(year, month - 1, day, hours, minutes);

describe("dateKey", () => {
  it("round-trips a local day", () => {
    expect(dateKey(local(2026, 12, 4))).toBe("2026-12-04");
    expect(dateOfKey("2026-12-04")).toEqual(local(2026, 12, 4));
  });
  it("is null for what is not a day", () => {
    expect(dateOfKey("next week")).toBeNull();
    expect(dateOfKey(null)).toBeNull();
  });
});

describe("viewDays", () => {
  it("is one day", () => {
    expect(viewDays("day", local(2026, 12, 14, 15))).toEqual([local(2026, 12, 14)]);
  });
  it("is Monday to Sunday", () => {
    const days = viewDays("week", local(2026, 12, 17));
    expect(days).toHaveLength(7);
    expect(days[0]).toEqual(local(2026, 12, 14));
    expect(days[6]).toEqual(local(2026, 12, 20));
  });
  it("covers the month in whole weeks", () => {
    // December 2026 starts on a Tuesday and ends on a Thursday.
    const days = viewDays("month", local(2026, 12, 20));
    expect(days[0]).toEqual(local(2026, 11, 30));
    expect(days[days.length - 1]).toEqual(local(2027, 1, 3));
    expect(days.length % 7).toBe(0);
    expect(days).toHaveLength(35);
  });
  it("adds no week when the month ends on a Sunday", () => {
    // May 2026 ends on Sunday the 31st.
    const days = viewDays("month", local(2026, 5, 10));
    expect(days[days.length - 1]).toEqual(local(2026, 5, 31));
  });
});

describe("stepAnchor", () => {
  it("steps a month from its first", () => {
    expect(stepAnchor("month", local(2027, 1, 31), 1)).toEqual(local(2027, 2, 1));
    expect(stepAnchor("month", local(2027, 1, 31), -1)).toEqual(local(2026, 12, 1));
  });
  it("steps weeks from their Monday and days by one", () => {
    expect(stepAnchor("week", local(2026, 12, 17), 1)).toEqual(local(2026, 12, 21));
    expect(stepAnchor("day", local(2026, 12, 31, 9), 1)).toEqual(local(2027, 1, 1));
  });
});

describe("viewHolds", () => {
  it("holds the month, not its neighbours shown", () => {
    expect(viewHolds("month", local(2026, 12, 1), local(2026, 12, 31))).toBe(true);
    expect(viewHolds("month", local(2026, 12, 1), local(2026, 11, 30))).toBe(false);
    expect(viewHolds("week", local(2026, 12, 17), local(2026, 12, 14))).toBe(true);
  });
});

describe("dragSpan", () => {
  const day = local(2026, 12, 14);
  it("snaps the start down and the end up", () => {
    expect(dragSpan(day, 9 * 60 + 7, 10 * 60 + 20)).toEqual({ start: local(2026, 12, 14, 9), end: local(2026, 12, 14, 10, 30) });
  });
  it("works dragged upwards", () => {
    expect(dragSpan(day, 11 * 60, 9 * 60 + 50)).toEqual({ start: local(2026, 12, 14, 9, 45), end: local(2026, 12, 14, 11) });
  });
  it("is at least one step", () => {
    expect(dragSpan(day, 600, 600)).toEqual({ start: local(2026, 12, 14, 10), end: local(2026, 12, 14, 10, 15) });
  });
  it("stays inside the day", () => {
    expect(dragSpan(day, 1430, 1500)).toEqual({ start: local(2026, 12, 14, 23, 45), end: local(2026, 12, 15) });
    expect(dragSpan(day, 1440, 1440)).toEqual({ start: local(2026, 12, 14, 23, 45), end: local(2026, 12, 15) });
  });
});

describe("placeInColumns", () => {
  const place = (parts: [string, number, number][], minimum = 0) =>
    Object.fromEntries(placeInColumns(parts.map(([item, from, to]) => ({ item, from, to })), minimum).map((part) => [part.item, [part.column, part.columns]]));

  it("keeps things that do not overlap full width", () => {
    expect(place([["a", 60, 120], ["b", 120, 180]])).toEqual({ a: [0, 1], b: [0, 1] });
  });
  it("puts overlapping things side by side", () => {
    expect(place([["a", 60, 180], ["b", 90, 120], ["c", 100, 200]])).toEqual({ a: [0, 3], b: [1, 3], c: [2, 3] });
  });
  it("reuses a column once it is free", () => {
    expect(place([["a", 60, 240], ["b", 60, 120], ["c", 130, 200]])).toEqual({ a: [0, 2], b: [1, 2], c: [1, 2] });
  });
  it("counts a short thing as tall as it is drawn", () => {
    expect(place([["a", 60, 65], ["b", 80, 120]], 30)).toEqual({ a: [0, 2], b: [1, 2] });
  });
});
