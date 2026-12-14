import { describe, expect, it } from "vitest";
import { draftSections, type FreeTarget, sectionTargets } from "./fitSpec";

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
