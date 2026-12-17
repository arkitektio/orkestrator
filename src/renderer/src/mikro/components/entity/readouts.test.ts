import { describe, expect, it } from "vitest";
import {
  Origin,
  ReadoutAggregate,
  type ReadoutMeasureFragment,
  ReadoutPick,
  ReadoutSource,
  ReadoutWithin,
} from "../../api/graphql";
import {
  acceptsFor,
  blankMeasure,
  cellText,
  defaultsMissing,
  filledRows,
  inputOf,
  measureKeyOf,
  originAsked,
  readsValue,
  rowOf,
  withOrigin,
} from "./readouts";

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
      accepts: [],
      protocol: "7",
      unit: "µm",
      aggregate: ReadoutAggregate.Mean,
      range: { min: 10, max: null },
    };
    const input = inputOf(rowOf(stored));
    expect(input).toMatchObject({ ...stored, accepts: undefined, range: { min: 10, max: null } });
    expect(filledRows([blankMeasure(), rowOf(stored)])).toHaveLength(1);
  });

  it("suggests the kinds' defaults a readout lacks, each once", () => {
    const length = { ...rowOf({ key: "ais_length", feature: "ais", source: ReadoutSource.Scalar, accepts: [], aggregate: ReadoutAggregate.Only }) };
    const kinds = [
      { measures: [{ key: "ais_length", feature: "ais", source: ReadoutSource.Scalar, accepts: [], aggregate: ReadoutAggregate.Only }] },
      {
        measures: [
          { key: "soma_area", feature: "soma", source: ReadoutSource.Scalar, accepts: [], aggregate: ReadoutAggregate.Only },
          { key: "ais_length", feature: "ais", source: ReadoutSource.Scalar, accepts: [], aggregate: ReadoutAggregate.Mean },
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

const measure = (more: Partial<ReadoutMeasureFragment> = {}): ReadoutMeasureFragment => ({
  key: "clusters",
  feature: "ais",
  source: ReadoutSource.Scalar,
  sourceKey: "org/clusters",
  accepts: [],
  aggregate: ReadoutAggregate.Only,
  within: ReadoutWithin.Self,
  ...more,
});
const value = (origin: Origin, key = "org/clusters") => ({ source: ReadoutSource.Scalar, key, members: 1, origin });

describe("saving a readout as it was read", () => {
  it("keeps the variants a column reads, and what its path's steps ask", () => {
    const accepts = [
      { key: "org/clusters", origin: Origin.Judged, creator: "7" },
      { key: "ais_suite/n_clusters", app: "ais" },
    ];
    const steps = [{ direct: false, origin: Origin.Judged, key: "mask" }];
    const input = inputOf(rowOf(measure({ accepts, path: { feature: "ais", steps, pick: ReadoutPick.Only } })));
    expect(input.accepts).toEqual(accepts);
    expect(input.path?.steps?.[0]).toMatchObject({ origin: Origin.Judged, key: "mask" });
    expect(inputOf(rowOf(measure())).accepts).toBeUndefined();
  });

  it("reads a key typed over its variants, not the variants", () => {
    const row = { ...rowOf(measure({ accepts: [{ key: "org/clusters", origin: Origin.Judged }] })), sourceKey: "org/length" };
    expect(inputOf(row)).toMatchObject({ sourceKey: "org/length", accepts: undefined });
  });
});

describe("who says a column's value", () => {
  it("is kept on picking a value only where the key was found both ways", () => {
    const both = [value(Origin.Computed), value(Origin.Judged)];
    expect(acceptsFor(both[1], both)).toEqual([{ key: "org/clusters", origin: Origin.Judged }]);
    expect(acceptsFor(both[1], [both[1], value(Origin.Computed, "org/length")])).toEqual([]);
  });

  it("is set for every variant, and either way is no variant at all", () => {
    const row = rowOf(measure());
    const judged = { ...row, accepts: withOrigin(row, Origin.Judged) };
    expect(originAsked(judged)).toBe(Origin.Judged);
    expect([readsValue(judged, value(Origin.Judged)), readsValue(judged, value(Origin.Computed))]).toEqual([true, false]);
    expect(withOrigin(judged, null)).toEqual([]);
  });
});
