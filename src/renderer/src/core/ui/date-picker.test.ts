import { describe, expect, it } from "vitest";
import { dayLabel, formatDay, parseDay } from "./date-picker";

describe("day text", () => {
  it("round-trips a day without shifting it", () => {
    const day = parseDay("2026-12-09")!;
    expect([day.getFullYear(), day.getMonth(), day.getDate()]).toEqual([2026, 11, 9]);
    expect(formatDay(day)).toBe("2026-12-09");
  });

  it("reads the day off an ISO time", () => {
    expect(formatDay(parseDay("2026-03-01T23:30:00Z")!)).toBe("2026-03-01");
  });

  it("is no day for anything else", () => {
    expect(parseDay("")).toBeUndefined();
    expect(parseDay("next week")).toBeUndefined();
    expect(parseDay("2026-02-31")).toBeUndefined();
    expect(parseDay(20261209)).toBeUndefined();
  });

  it("labels a day, and shows other text as it is", () => {
    expect(dayLabel("2026-12-09")).toBe("9 Dec 2026");
    expect(dayLabel("spring")).toBe("spring");
    expect(dayLabel(undefined)).toBeUndefined();
  });
});
