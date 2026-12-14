import { describe, expect, it } from "vitest";
import { BoundsTransform } from "../api/graphql";
import {
  boundsProblem,
  defaultBounds,
  draftSections,
  type FreeTarget,
  matchingSpread,
  sectionTargets,
  spreadBounds,
  SPREADS,
} from "./fitSpec";

const target = (key: string, scope: FreeTarget["scope"]) => ({ key, scope }) as FreeTarget;

const TARGETS = [
  target("temperature", {}),
  target("ais gnabar", { cell: "c", compartment: "AIS" }),
  target("soma gkbar", { cell: "c", compartment: "soma" }),
  target("ais1 length", { cell: "c", section: "ais1" }),
];
const SECTIONS = [
  { id: "soma", cellId: "c", category: "soma" },
  { id: "ais1", cellId: "c", category: "AIS" },
  { id: "ais2", cellId: "c", category: "AIS" },
];

describe("fit spec scopes", () => {
  it("offers a section its compartment's values and its own", () => {
    expect(sectionTargets(TARGETS, "c", "AIS", "ais1").map((t) => t.key)).toEqual(["ais gnabar", "ais1 length"]);
    expect(sectionTargets(TARGETS, "c", "AIS", "ais2").map((t) => t.key)).toEqual(["ais gnabar"]);
  });

  it("lights every section of a freed compartment, and a freed section alone", () => {
    expect(draftSections(TARGETS, { "ais gnabar": {} }, SECTIONS)).toEqual(new Set(["ais1", "ais2"]));
    expect(draftSections(TARGETS, { "ais1 length": {} }, SECTIONS)).toEqual(new Set(["ais1"]));
  });

  it("lights nothing out for model-wide values", () => {
    expect(draftSections(TARGETS, { temperature: {} }, SECTIONS)).toBeNull();
  });
});

describe("fit spec bounds", () => {
  const { Log, Linear } = BoundsTransform;

  it("frees a value at ±20% around it, on a log scale", () => {
    expect(defaultBounds("0.014 S/cm2", Log, true)).toEqual({ lower: "0.0112 S/cm2", upper: "0.0168 S/cm2", transform: Log });
  });

  it("mirrors the spread for a negative value and keeps it linear", () => {
    expect(defaultBounds("-63 mV", Log, true)).toEqual({ lower: "-75.6 mV", upper: "-50.4 mV", transform: Linear });
  });

  it("keeps a target's linear scale, and has no log for one that refuses it", () => {
    expect(defaultBounds("-70 mV", Linear, true).transform).toBe(Linear);
    expect(defaultBounds("310.15 K", Log, false).transform).toBe(Linear);
  });

  it("leaves the bounds to be typed when there is nothing to spread around", () => {
    expect(defaultBounds("0 S/cm2", Log, true)).toEqual({ lower: "", upper: "", transform: Linear });
    expect(spreadBounds("", SPREADS[0])).toBeNull();
  });

  it("recognises the spread bounds were made with", () => {
    const x10 = SPREADS.find((s) => s.id === "x10")!;
    const bounds = { ...spreadBounds("0.014 S/cm2", x10)!, transform: Log };
    expect(bounds).toMatchObject({ lower: "0.0014 S/cm2", upper: "0.14 S/cm2" });
    expect(matchingSpread(bounds, "0.014 S/cm2")).toBe(x10);
    expect(matchingSpread({ ...bounds, upper: "1 S/cm2" }, "0.014 S/cm2")).toBeNull();
  });

  it("refuses bounds that leave out the model's value", () => {
    const bounds = { lower: "2 S/cm2", upper: "555 S/cm2", transform: Linear };
    expect(boundsProblem(bounds, "0.014 S/cm2")).toBe("the model's value lies outside the bounds");
    expect(boundsProblem(bounds, "3 S/cm2")).toBeNull();
    // Another unit is the server's to judge.
    expect(boundsProblem(bounds, "14 mS/cm2")).toBeNull();
  });
});
