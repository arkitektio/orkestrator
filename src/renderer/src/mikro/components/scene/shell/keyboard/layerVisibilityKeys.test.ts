import { describe, expect, it } from "vitest";
import { layerSlotForCode, soloPlan, toggledVisibility } from "./layerVisibilityKeys";

describe("layerSlotForCode", () => {
  it("counts 1..9 from the first slot", () => {
    expect(layerSlotForCode("Digit1")).toBe(0);
    expect(layerSlotForCode("Digit9")).toBe(8);
  });

  it("puts 0 at the end of the run, not the start", () => {
    expect(layerSlotForCode("Digit0")).toBe(9);
  });

  it("ignores the numpad and every non-digit key", () => {
    // Numpad0 would be a reasonable alias, but it is a separate binding to
    // decide on rather than something to fall into by loose matching.
    expect(layerSlotForCode("Numpad1")).toBeNull();
    expect(layerSlotForCode("KeyD")).toBeNull();
    expect(layerSlotForCode("Digit")).toBeNull();
    expect(layerSlotForCode("")).toBeNull();
  });

  it("is keyed on the physical key, so shifted digit glyphs are irrelevant", () => {
    // What a US keyboard reports in `key` for Shift+1. If the binding ever
    // regresses to matching `key`, this is what it would have to accept.
    expect(layerSlotForCode("!")).toBeNull();
  });
});

describe("toggledVisibility", () => {
  it("hides a layer that is shown", () => {
    expect(toggledVisibility(true)).toBe(false);
  });

  it("shows a layer that is hidden", () => {
    expect(toggledVisibility(false)).toBe(true);
  });

  it("treats an unset flag as shown, matching the eye button", () => {
    expect(toggledVisibility(undefined)).toBe(false);
  });
});

describe("soloPlan", () => {
  const layers = [
    { id: "a", visible: true },
    { id: "b" },
    { id: "c", visible: false },
  ];

  it("shows only the target and remembers what was shown", () => {
    const plan = soloPlan(layers, "c", null);
    expect(plan.writes).toEqual({ a: false, b: false, c: true });
    expect(plan.remember).toEqual({ a: true, b: true, c: false });
  });

  it("puts back what was shown when pressed again on the soloed layer", () => {
    const solo = [
      { id: "a", visible: false },
      { id: "b", visible: false },
      { id: "c", visible: true },
    ];
    const plan = soloPlan(solo, "c", { a: true, b: true, c: false });
    expect(plan.writes).toEqual({ a: true, b: true, c: false });
    expect(plan.remember).toBeNull();
  });

  it("shows everything when there is nothing to put back", () => {
    const solo = [
      { id: "a", visible: false },
      { id: "b", visible: true },
    ];
    expect(soloPlan(solo, "b", null).writes).toEqual({ a: true });
  });

  it("moves the solo to another layer rather than undoing it", () => {
    const solo = [
      { id: "a", visible: false },
      { id: "b", visible: true },
    ];
    const plan = soloPlan(solo, "a", { a: true, b: true });
    expect(plan.writes).toEqual({ a: true, b: false });
    // Still what was shown before the first solo.
    expect(plan.remember).toEqual({ a: true, b: true });
  });

  it("does nothing for a scene with one layer", () => {
    expect(soloPlan([{ id: "a" }], "a", null).writes).toEqual({});
  });
});
