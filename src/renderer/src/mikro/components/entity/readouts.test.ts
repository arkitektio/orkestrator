import { describe, expect, it } from "vitest";
import { ReadoutAggregate, ReadoutSource, ReadoutWithin } from "../../api/graphql";
import { blankMeasure, cellText, defaultsMissing, filledRows, inputOf, measureKeyOf, rowOf } from "./readouts";

describe("readout measures", () => {
  it("makes a key of what was typed, and an input of a row", () => {
    expect(measureKeyOf("AIS length")).toBe("ais_length");
    expect(measureKeyOf("  2nd peak ΔF/F ")).toBe("nd_peak_f_f");
    const input = inputOf({ ...blankMeasure(), label: "AIS length", feature: "ais", sourceKey: " ais_suite/ais_length ", unit: "µm", max: "60" });
    expect(input).toMatchObject({
      key: "ais_length",
      label: "AIS length",
      feature: "ais",
      source: ReadoutSource.Scalar,
      sourceKey: "ais_suite/ais_length",
      unit: "µm",
      aggregate: ReadoutAggregate.Only,
      range: { min: null, max: 60 },
    });
  });

  it("reads an attribute on the whole thing and counts marks without a unit", () => {
    expect(inputOf({ ...blankMeasure(), key: "weight", feature: "soma", source: ReadoutSource.Attribute, sourceKey: "weight" }).feature).toBe("general");
    const marks = inputOf({ ...blankMeasure(), key: "spines", feature: "spine", source: ReadoutSource.Marks, sourceKey: "x", unit: "µm" });
    expect(marks).toMatchObject({ aggregate: ReadoutAggregate.Count, unit: undefined, sourceKey: undefined });
  });

  it("keeps a protocol only on scalars, which a measurement's data carries", () => {
    expect(inputOf({ ...blankMeasure(), key: "a", protocol: "7" }).protocol).toBe("7");
    expect(inputOf({ ...blankMeasure(), key: "m", source: ReadoutSource.Marks, protocol: "7" }).protocol).toBeUndefined();
  });

  it("reads inside the data by another kind's feature, and wants that kind", () => {
    const row = { ...blankMeasure(), label: "AIS count", feature: "ais", source: ReadoutSource.Marks, within: ReadoutWithin.Inside, kind: "7" };
    expect(inputOf(row)).toMatchObject({ key: "ais_count", feature: "ais", within: ReadoutWithin.Inside, kind: "7", aggregate: ReadoutAggregate.Count });
    expect(inputOf({ ...row, source: ReadoutSource.Scalar, sourceKey: "ais_suite/ais_length", protocol: "3" }).protocol).toBeUndefined();
    expect(() => inputOf({ ...row, kind: null })).toThrow(/what kind of thing is inside/);
    expect(inputOf({ ...blankMeasure(), label: "x", kind: "7" }).kind).toBeUndefined();
  });

  it("refuses a range that is not a number", () => {
    expect(() => inputOf({ ...blankMeasure(), key: "a", min: "ten" })).toThrow(/not a number/);
  });

  it("round-trips a stored measure and drops empty rows", () => {
    const stored = {
      key: "ais_length",
      label: "AIS length",
      feature: "ais",
      source: ReadoutSource.Scalar,
      sourceKey: "ais_suite/ais_length",
      protocol: "7",
      unit: "µm",
      aggregate: ReadoutAggregate.Mean,
      range: { min: 10, max: null },
    };
    const input = inputOf(rowOf(stored));
    expect(input).toMatchObject({ ...stored, range: { min: 10, max: null } });
    expect(filledRows([blankMeasure(), rowOf(stored)])).toHaveLength(1);
  });

  it("suggests the kinds' defaults a readout lacks, each once", () => {
    const length = { ...rowOf({ key: "ais_length", feature: "ais", source: ReadoutSource.Scalar, aggregate: ReadoutAggregate.Only }) };
    const kinds = [
      { measures: [{ key: "ais_length", feature: "ais", source: ReadoutSource.Scalar, aggregate: ReadoutAggregate.Only }] },
      {
        measures: [
          { key: "soma_area", feature: "soma", source: ReadoutSource.Scalar, aggregate: ReadoutAggregate.Only },
          { key: "ais_length", feature: "ais", source: ReadoutSource.Scalar, aggregate: ReadoutAggregate.Mean },
        ],
      },
    ];
    expect(defaultsMissing([length], kinds).map((row) => row.key)).toEqual(["soma_area"]);
    expect(defaultsMissing([], kinds).map((row) => row.key)).toEqual(["ais_length", "soma_area"]);
  });

  it("writes a cell as a number with its unit, or its code", () => {
    expect(cellText({ value: 31.2, unit: "µm" })).toBe("31.2 µm");
    expect(cellText({ value: 1 / 3, unit: null })).toBe("0.3333");
    expect(cellText({ value: 3 })).toBe("3");
    expect(cellText({ code: "KO", value: null })).toBe("KO");
    expect(cellText({ value: null })).toBeNull();
  });
});
