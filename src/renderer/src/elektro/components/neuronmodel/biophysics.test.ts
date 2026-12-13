import { describe, expect, it } from "vitest";
import {
  BoundsTransform,
  type CompartmentFragment,
  DistributionKind,
  IonStyle,
  type ListMechanismFragment,
} from "../../api/graphql";
import { fitPosition, mechanismGroups, temperatureText } from "./biophysics";

const uniform = (value: string) => ({ kind: DistributionKind.Uniform, value });
const hh: ListMechanismFragment = {
  id: "1",
  name: "hha_old",
  hash: "a84203dd80",
  createdAt: "",
  states: ["m", "h", "n"],
  ions: [],
  parameters: [{ name: "gnabar", dimension: "conductance_density", unit: "S/cm2", default: 0.12, description: "Peak Na conductance" }],
};
const dend: CompartmentFragment = {
  id: "dend",
  mechanisms: ["pas", "hha_old", "cad"],
  ions: [{ ion: "na", style: IonStyle.FixedReversal, reversalPotential: "50 millivolt" }],
  sectionParams: [
    { mechanism: "hha_old", param: "gnabar", trainable: true, distribution: uniform("0.0025 siemens / centimeter ** 2"), bounds: { lower: "0.001", upper: "0.1", transform: BoundsTransform.Log } },
    { mechanism: "pas", param: "e", trainable: false, distribution: { kind: DistributionKind.Linear, proximalValue: "-70 mV", distalValue: "-65 mV" } },
  ],
} as never;
const config = {
  mechanisms: [{ name: "hha_old", hash: "a84203dd80" }],
  mechanismParams: [
    { mechanism: "pas", param: "g", value: "0.0002 siemens / centimeter ** 2" },
    { mechanism: "pas", param: "e", value: "-80 mV" },
  ],
};

describe("mechanismGroups", () => {
  const groups = mechanismGroups(dend, config, [hh]);

  it("puts mechanisms with values first, defaults last", () => {
    expect(groups.map((g) => g.name)).toEqual(["pas", "hha_old", "cad"]);
    expect(groups[2].params).toEqual([]);
  });

  it("reads values with units, a compartment value over a model-wide one", () => {
    const pas = groups[0].params;
    expect(pas).toEqual([
      expect.objectContaining({ param: "g", value: "0.0002 S/cm²", scope: "model" }),
      expect.objectContaining({ param: "e", value: "−70 → −65 mV", scope: "compartment", kind: "linear" }),
    ]);
  });

  it("links the pinned definition and carries its default and the fit range", () => {
    const [gnabar] = groups[1].params;
    expect(groups[1].mechanism?.hash).toBe("a84203dd80");
    expect(gnabar).toMatchObject({ value: "0.0025 S/cm²", defaultValue: "0.12 S/cm²", description: "Peak Na conductance" });
    expect(gnabar.fit).toMatchObject({ lower: "0.001", upper: "0.1", log: true });
    expect(gnabar.fit!.position).toBeCloseTo(Math.log(2.5) / Math.log(100), 5);
  });
});

describe("helpers", () => {
  it("places a value in its range, linear or log, clamped", () => {
    expect(fitPosition(5, 0, 10, false)).toBe(0.5);
    expect(fitPosition(0.01, 0.001, 0.1, true)).toBeCloseTo(0.5);
    expect(fitPosition(20, 0, 10, false)).toBe(1);
    expect(fitPosition(null, 0, 10, false)).toBeNull();
  });

  it("gives a kelvin temperature in °C too", () => {
    expect(temperatureText("310.15 kelvin")).toBe("310.15 K · 37 °C");
    expect(temperatureText("6.3 degree_Celsius")).toBe("6.3 °C");
  });
});
