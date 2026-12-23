import { describe, expect, it } from "vitest";
import cases from "./factValue.fixtures.json";
import { factValueAt, type Extent, type FactValueLike } from "./factValue";
import { convert, readQuantity, unitSymbol } from "./factUnits";

/**
 * `factValue.fixtures.json` is what mikro's own `factkit.values` answered for
 * these values and positions: the two readings must never part.
 */
describe("factValueAt answers as the server does", () => {
  for (const { name, value, size, answers } of cases) {
    it(name, () => {
      const extent: Extent = Object.fromEntries(
        Object.entries(size).map(([axis, length]) => [axis, [0, length] as const]),
      );
      for (const { at, scalar, needs, lookup, knownBy } of answers) {
        const position = at as Record<string, number>;
        const answer = factValueAt(value as FactValueLike, position, extent);
        const said = scalar as { number?: number; unit?: string | null } | null;
        if (said?.number !== undefined) {
          const got = answer.scalar as { number: number; unit: string | null };
          expect(got.number).toBeCloseTo(said.number, 9);
          expect(got.unit).toBe(said.unit);
        } else {
          expect(answer.scalar).toEqual(scalar);
        }
        expect([...answer.needs].sort()).toEqual([...needs].sort());
        expect(answer.lookup && { dataset: answer.lookup.dataset, at: answer.lookup.at }).toEqual(lookup);
        expect(answer.knownBy).toBe(knownBy);
      }
    });
  }

  it("says nothing for a kind it does not know", () => {
    const value = { __typename: "SplineValue" } as unknown as FactValueLike;
    expect(factValueAt(value, {}, {}).scalar).toBeNull();
  });
});

describe("units", () => {
  it("are shown by their symbol, and as spelled when unknown", () => {
    expect(unitSymbol("milliwatt")).toBe("mW");
    expect(unitSymbol("degree_Celsius")).toBe("°C");
    expect(unitSymbol("milliwatt / centimeter ** 2")).toBe("mW/cm²");
    expect(unitSymbol("elementary_charge / angstrom ** 2 / second")).toBe("e⁻/Å²/s");
    expect(unitSymbol("kiloelectron_volt")).toBe("keV");
    expect(unitSymbol("furlong")).toBe("furlong");
  });

  it("convert only within what they measure", () => {
    expect(convert(1, "second", "millisecond")).toBe(1000);
    expect(convert(1, "second", "meter")).toBeNull();
    expect(convert(1, "furlong", "meter")).toBeNull();
    expect(convert(2, "degree_Celsius", "kelvin", true)).toBeNull();
    expect(convert(20, "degree_Celsius", "kelvin")).toBeCloseTo(293.15);
  });

  it("are read off a quantity", () => {
    expect(readQuantity("-2.5e-3 volt")).toEqual({ number: -0.0025, unit: "volt" });
    expect(readQuantity("0.5 dimensionless")).toEqual({ number: 0.5, unit: null });
  });
});
