import { describe, expect, it } from "vitest";
import { ElementKind } from "@/mikro/api/graphql";
import { DETECTORS, OBJECTIVES, instrumentTitle, inventory, partCount, partName, partNames, shortRef } from "./instrumentFacts";

const parts = [
  { id: "a", kind: ElementKind.Laser, label: "488", manufacturer: "Coherent", model: "OBIS" },
  { id: "b", kind: ElementKind.Laser, label: "", manufacturer: "Coherent", model: "OBIS 561" },
  { id: "c", kind: ElementKind.Objective, label: null, manufacturer: null, model: null },
  { id: "d", kind: ElementKind.Sample, label: "Sample" },
  { id: "e", kind: ElementKind.Ccd, label: "Camera 1" },
];

describe("instrumentFacts", () => {
  it("shortens a content ref and titles the instrument by its name, else by the ref", () => {
    expect(shortRef("sha256:0123456789abcdef")).toBe("01234567");
    expect(instrumentTitle({ ref: "sha256:0123456789abcdef" })).toBe("Instrument 01234567");
    expect(instrumentTitle({ ref: "sha256:0123456789abcdef", name: " " })).toBe("Instrument 01234567");
    expect(instrumentTitle({ ref: "sha256:0123456789abcdef", name: "LSM 980" })).toBe("LSM 980");
  });

  it("names a part by its label, then its make, then its kind", () => {
    expect(partName(parts[0])).toBe("488");
    expect(partName(parts[1])).toBe("Coherent OBIS 561");
    expect(partName(parts[2])).toBe("Objective");
  });

  it("lists the parts of some kinds in graph order", () => {
    expect(partNames(parts, OBJECTIVES)).toEqual(["Objective"]);
    expect(partNames(parts, DETECTORS)).toEqual(["Camera 1"]);
  });

  it("counts parts per kind and leaves the sample out", () => {
    expect(inventory(parts).map((entry) => [entry.kind, entry.count])).toEqual([
      [ElementKind.Objective, 1],
      [ElementKind.Laser, 2],
      [ElementKind.Ccd, 1],
    ]);
    expect(partCount(parts)).toBe(4);
  });
});
