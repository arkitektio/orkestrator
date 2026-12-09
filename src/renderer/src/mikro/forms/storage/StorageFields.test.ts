import { describe, expect, it } from "vitest";
import { SlotLabelling } from "../../api/graphql";
import { conditionsInputOf, layoutInputOf, layoutValuesOf } from "./StorageFields";

describe("storage layout fields", () => {
  it("sends no layout for a place without slots", () => {
    expect(layoutInputOf({ ...layoutValuesOf(null, null), slotted: false })).toBeNull();
  });

  it("turns the typed counts into numbers, leaving out levels nobody gave", () => {
    const values = { ...layoutValuesOf(null, null), slotted: true, rows: "8", columns: "12" };
    expect(layoutInputOf(values)).toEqual({ rows: 8, columns: 12, levels: undefined, labelling: SlotLabelling.Alphanumeric });
  });

  it("refuses a count that is not a whole number, naming it", () => {
    expect(() => layoutInputOf({ ...layoutValuesOf(null, null), slotted: true, columns: "2.5" })).toThrow(/Columns/);
    expect(() => layoutInputOf({ ...layoutValuesOf(null, null), slotted: true, rows: "0" })).toThrow(/Rows/);
  });

  it("reads a stored layout and its conditions back into the form", () => {
    const values = layoutValuesOf(
      { rows: 9, columns: 9, levels: 3, labelling: SlotLabelling.Numeric, capacity: 243 } as never,
      { temperature: -80, note: "upright" } as never,
    );
    expect(values).toMatchObject({ slotted: true, rows: "9", levels: "3", labelling: SlotLabelling.Numeric, temperature: "-80", note: "upright" });
  });

  it("sends conditions only when something is said", () => {
    const blank = layoutValuesOf(null, null);
    expect(conditionsInputOf(blank)).toBeNull();
    expect(conditionsInputOf({ ...blank, temperature: "-20" })).toEqual({ temperature: -20, note: undefined });
    expect(() => conditionsInputOf({ ...blank, temperature: "cold" })).toThrow(/number/);
  });
});
