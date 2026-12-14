// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { type HistoryEntryFragment, type ListEventFragment, RoleDirection } from "../../api/graphql";
import { clockOf, dayKey, lineMarks, monthGrid, withClock, withDay } from "./calendarDays";

describe("monthGrid", () => {
  it("is six weeks from the Monday on or before the 1st", () => {
    const days = monthGrid(new Date(2026, 4, 20)); // May 2026: the 1st is a Friday
    expect(days).toHaveLength(42);
    expect(dayKey(days[0]!)).toBe("2026-04-27");
    expect(days[0]!.getDay()).toBe(1);
    expect(days.some((day) => dayKey(day) === "2026-05-31")).toBe(true);
  });
});

describe("withDay / withClock", () => {
  it("moves the day and keeps the clock", () => {
    const moved = withDay(new Date(2026, 4, 3), new Date(2026, 0, 1, 9, 30));
    expect(dayKey(moved)).toBe("2026-05-03");
    expect(clockOf(moved)).toBe("09:30");
    expect(clockOf(withClock(moved, "14:05"))).toBe("14:05");
  });

  it("takes noon for a day with no time yet", () => {
    expect(clockOf(withDay(new Date(2026, 4, 3), null))).toBe("12:00");
  });
});

const entry = (id: string, entity: string, event: string, start: string, direction: RoleDirection) =>
  ({
    id,
    role: "r",
    parameters: {},
    entity: { id: entity, name: entity },
    event: { id: event, name: event, start, participants: [{ id, role: "r", direction, entity: { id: entity, name: entity } }] },
  }) as unknown as HistoryEntryFragment;

const measurement = (id: string, entity: string, start: string) =>
  ({ id, name: id, start, measured: [{ id: `m${id}`, entity: { id: entity, name: entity } }] }) as unknown as ListEventFragment;

describe("lineMarks", () => {
  const history = [
    entry("p1", "brain", "perfusion", "2026-05-15T09:00:00Z", RoleDirection.Out),
    entry("p2", "slice", "sectioning", "2026-05-16T09:00:00Z", RoleDirection.Out),
    entry("p3", "brain", "sectioning", "2026-05-16T09:00:00Z", RoleDirection.In),
    entry("p4", "brain", "later-stain", "2026-06-01T09:00:00Z", RoleDirection.Through),
    entry("p5", "slice", "stain", "2026-05-18T09:00:00Z", RoleDirection.Through),
  ];

  it("has its own events and its lineage's up to where it was made", () => {
    const marks = lineMarks({ entityId: "slice", ancestors: new Set(["brain"]), history, measurements: [] });
    expect(marks.map((mark) => [mark.id, mark.own])).toEqual([
      ["perfusion", false],
      ["sectioning", true],
      ["stain", true],
    ]);
  });

  it("has measurements of it, and of its lineage only before it was made", () => {
    const marks = lineMarks({
      entityId: "slice",
      ancestors: new Set(["brain"]),
      history,
      measurements: [measurement("brain-mri", "brain", "2026-05-10T09:00:00Z"), measurement("brain-late", "brain", "2026-07-01T09:00:00Z"), measurement("confocal", "slice", "2026-05-22T09:00:00Z")],
    });
    expect(marks.filter((mark) => mark.measurement).map((mark) => mark.id)).toEqual(["brain-mri", "confocal"]);
  });
});
