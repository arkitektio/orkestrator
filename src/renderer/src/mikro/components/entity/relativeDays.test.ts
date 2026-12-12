import { describe, expect, it } from "vitest";
import { calendarDays, relativeDayLabel, spanLabel } from "./relativeDays";

const at = (day: string, time = "12:00") => new Date(`${day}T${time}:00`);

describe("calendarDays", () => {
  it("counts local midnights, not 24-hour spans", () => {
    expect(calendarDays(at("2026-12-10", "08:00"), at("2026-12-09", "22:00"))).toBe(1);
    expect(calendarDays(at("2026-12-10", "23:00"), at("2026-12-10", "01:00"))).toBe(0);
    expect(calendarDays(at("2026-12-01"), at("2026-12-10"))).toBe(-9);
  });
});

describe("spanLabel", () => {
  it("leads with years once there are any", () => {
    expect(spanLabel(12)).toBe("12 days");
    expect(spanLabel(47)).toBe("2 months");
    expect(spanLabel(211)).toBe("7 months");
    expect(spanLabel(-365)).toBe("1 year");
    expect(spanLabel(800)).toBe("2 years");
  });
});

describe("relativeDayLabel", () => {
  it("says it against today when nothing is picked", () => {
    const today = new Date();
    expect(relativeDayLabel(today)).toBe("today");
    expect(relativeDayLabel(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 12, 9))).toBe("12 days ago");
    expect(relativeDayLabel(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 3, 9))).toBe("in 3 days");
  });

  it("says it against a picked day", () => {
    const picked = at("2026-11-20");
    expect(relativeDayLabel(at("2026-11-20", "18:00"), picked)).toBe("same day");
    expect(relativeDayLabel(at("2026-11-15"), picked)).toBe("5 days before");
    expect(relativeDayLabel(at("2026-12-02"), picked)).toBe("12 days after");
  });
});
