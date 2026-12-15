import { describe, expect, it } from "vitest";
import { addDays, clipToDay, clockOf, DAY_MINUTES, fromLocalInput, hoursShown, hoursText, minutesText, openingProblem, parseClock, slotAt, startOfWeek, toLocalInput, weekDays } from "./scheduleTime";

const at = (day: number, hours: number, minutes = 0) => new Date(2026, 11, day, hours, minutes).getTime();

describe("weeks", () => {
  it("start on Monday", () => {
    // 2026-12-13 is a Sunday, 2026-12-14 a Monday.
    expect(startOfWeek(new Date(2026, 11, 13, 15)).getDate()).toBe(7);
    expect(startOfWeek(new Date(2026, 11, 14, 0, 1)).getDate()).toBe(14);
    expect(weekDays(startOfWeek(new Date(2026, 11, 16))).map((day) => day.getDate())).toEqual([14, 15, 16, 17, 18, 19, 20]);
  });
  it("step by calendar days", () => {
    expect(addDays(new Date(2026, 11, 31), 1).getMonth()).toBe(0);
  });
});

describe("clipToDay", () => {
  const day = new Date(2026, 11, 14);
  it("gives the minutes of a window on the day", () => {
    expect(clipToDay({ start: at(14, 9), end: at(14, 17, 30) }, day)).toEqual({ from: 540, to: 1050 });
  });
  it("cuts a window running over midnight", () => {
    expect(clipToDay({ start: at(13, 22), end: at(14, 2) }, day)).toEqual({ from: 0, to: 120 });
    expect(clipToDay({ start: at(14, 22), end: at(15, 2) }, day)).toEqual({ from: 1320, to: DAY_MINUTES });
  });
  it("misses another day", () => {
    expect(clipToDay({ start: at(15, 9), end: at(15, 10) }, day)).toBeNull();
  });
});

describe("hoursShown", () => {
  const days = [new Date(2026, 11, 14), new Date(2026, 11, 15)];
  it("spans what is in the days", () => {
    expect(hoursShown([{ start: at(14, 7, 30), end: at(14, 19) }], days)).toEqual([7, 19]);
  });
  it("ignores whole days and falls back", () => {
    expect(hoursShown([{ start: at(14, 0), end: at(16, 0) }], days)).toEqual([8, 18]);
  });
  it("widens to the minimum", () => {
    expect(hoursShown([{ start: at(14, 10), end: at(14, 11) }], days)).toEqual([7, 15]);
    expect(hoursShown([{ start: at(14, 20), end: at(14, 23) }], days)).toEqual([16, 24]);
  });
});

describe("slotAt", () => {
  const free = [{ start: at(14, 9), end: at(14, 12) }];
  it("snaps down to the step", () => {
    expect(slotAt(free, at(14, 10, 7), 60)).toBe(at(14, 10));
  });
  it("moves back so the duration fits", () => {
    expect(slotAt(free, at(14, 11, 40), 60)).toBe(at(14, 11));
  });
  it("starts at the opening rather than before it", () => {
    const odd = [{ start: at(14, 9, 10), end: at(14, 12) }];
    expect(slotAt(odd, at(14, 9, 12), 30)).toBe(at(14, 9, 10));
  });
  it("refuses outside a window, or a window too short", () => {
    expect(slotAt(free, at(14, 13), 60)).toBeNull();
    expect(slotAt(free, at(14, 10), 240)).toBeNull();
  });
});

describe("clocks", () => {
  it("parse and print", () => {
    expect(parseClock("09:30")).toBe(570);
    expect(parseClock("00:00", true)).toBe(DAY_MINUTES);
    expect(parseClock("9")).toBeNull();
    expect(parseClock("25:00")).toBeNull();
    expect(clockOf(570)).toBe("09:30");
  });
  it("check an opening", () => {
    expect(openingProblem({ weekday: 0, opens: "09:00", closes: "17:00" })).toBeNull();
    expect(openingProblem({ weekday: 0, opens: "18:00", closes: "00:00" })).toBeNull();
    expect(openingProblem({ weekday: 0, opens: "17:00", closes: "09:00" })).toBe("Closes before it opens");
  });
  it("say durations", () => {
    expect(minutesText(45)).toBe("45 min");
    expect(minutesText(60)).toBe("1 h");
    expect(minutesText(150)).toBe("2 h 30 min");
  });
});

describe("hoursText", () => {
  it("runs equal days together", () => {
    const weekdays = [0, 1, 2, 3, 4].map((weekday) => ({ weekday, opens: "09:00", closes: "17:00" }));
    expect(hoursText([...weekdays, { weekday: 5, opens: "10:00", closes: "14:00" }])).toBe("Mon–Fri 09:00–17:00 · Sat 10:00–14:00");
  });
  it("keeps apart days that are not next to each other", () => {
    expect(hoursText([{ weekday: 0, opens: "09:00", closes: "12:00" }, { weekday: 2, opens: "09:00", closes: "12:00" }])).toBe("Mon 09:00–12:00 · Wed 09:00–12:00");
  });
  it("says closed", () => {
    expect(hoursText([])).toBe("Closed every day");
  });
});

describe("local inputs", () => {
  it("round-trip a time", () => {
    const value = toLocalInput(new Date(2026, 11, 14, 9, 5));
    expect(value).toBe("2026-12-14T09:05");
    expect(fromLocalInput(value)?.getTime()).toBe(new Date(2026, 11, 14, 9, 5).getTime());
    expect(fromLocalInput("")).toBeNull();
    expect(toLocalInput(null)).toBe("");
  });
});
