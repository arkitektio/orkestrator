import { describe, expect, it } from "vitest";
import {
  BoundsTransform,
  FitTargetKind,
  type FitSpecFragment,
  type FitTableFragment,
  type FittedModelFragment,
} from "../api/graphql";
import { comparableFits, comparisonOf, fitOf, fractionIn, isStepsTable, readHistory, readTarget, unitFactor } from "./fitHistory";

const table = (columns: [string, string | null][]) =>
  ({
    id: "1",
    name: "t",
    store: { id: "s" },
    columns: columns.map(([name, unit], order) => ({ id: name, name, unit, order, longName: null, axisType: null })),
  }) as unknown as FitTableFragment;

const STEPS = table([["step", null], ["loss", null], ["value_0", "S/cm2"], ["prediction_0", "Hz"], ["prediction_1", "Hz"]]);
const free = (lower: string, upper: string) =>
  ({
    free: [
      {
        kind: FitTargetKind.SectionParam,
        compartment: "AIS",
        mechanism: "na",
        param: "gbar",
        bounds: { lower, upper, transform: BoundsTransform.Log },
      },
    ],
  }) as unknown as Pick<FitSpecFragment, "free">;
const ROWS = [
  { step: 0, loss: 0.4, value_0: 1, prediction_0: 5, prediction_1: 9 },
  { step: 1, loss: 0.1, value_0: 0.1, prediction_0: 6, prediction_1: 10 },
  { step: 2, loss: 0.2, value_0: 0.01, prediction_0: 7, prediction_1: 11 },
];

describe("fit history", () => {
  it("knows a steps table by its columns", () => {
    expect(isStepsTable(STEPS)).toBe(true);
    expect(isStepsTable(table([["amplitude_pa", "pA"], ["rate_hz", "Hz"]]))).toBe(false);
  });

  it("reads each step, and the best one", () => {
    const history = readHistory(STEPS, ROWS, free("0.01 S/cm2", "1 S/cm2"))!;
    expect(history.best).toBe(1);
    expect(history.predictions).toEqual([[5, 9], [6, 10], [7, 11]]);
    expect(history.values[0].label).toBe("AIS · na.gbar");
    expect(history.values[0].fractions).toEqual([1, 0.5, 0]);
  });

  it("converts bounds typed with another prefix", () => {
    const [value] = readHistory(STEPS, ROWS, free("10 mS/cm2", "1000 mS/cm2"))!.values;
    expect(value.fractions!.map((f) => +f.toFixed(6))).toEqual([1, 0.5, 0]);
  });

  it("shows values without a track when their bounds are unknown or in another dimension", () => {
    expect(readHistory(STEPS, ROWS, null)!.values[0].fractions).toBeNull();
    expect(readHistory(STEPS, ROWS, free("1 mV", "2 mV"))!.values[0].fractions).toBeNull();
  });

  it("has no history without rows", () => expect(readHistory(STEPS, [], null)).toBeNull());

  it("scales prefixes, not lookalikes", () => {
    expect(unitFactor("mm", "um")).toBeCloseTo(1000);
    expect(unitFactor("µm", "um")).toBe(1);
    expect(unitFactor("S/cm**2", "S/cm²")).toBe(1);
    expect(unitFactor("K", "degC")).toBeNull();
  });

  it("keeps a place within the bounds", () => {
    expect(fractionIn(5, { lower: 0, upper: 10, log: false })).toBe(0.5);
    expect(fractionIn(11, { lower: 0, upper: 10, log: false })).toBe(1);
  });

  it("takes the target's first two columns as x and y", () => {
    const target = readTarget(table([["amplitude_pa", "pA"], ["rate_hz", "Hz"]]), [{ amplitude_pa: 100, rate_hz: 5 }]);
    expect(target).toEqual({ xLabel: "amplitude_pa (pA)", yLabel: "rate_hz (Hz)", names: ["100"], x: [100], y: [5] });
  });

  it("lists named features instead of drawing a curve", () => {
    const target = readTarget(table([["feature", null], ["value", null]]), [{ feature: "width", value: 2 }]);
    expect(target).toMatchObject({ names: ["width"], x: null, y: [2] });
  });

  it("reads the terms of a loss", () => {
    const steps = table([["step", null], ["loss", null], ["loss_width", null]]);
    const history = readHistory(steps, [{ step: 0, loss: -3, loss_width: 1 }], null)!;
    expect(history.terms).toEqual([{ name: "width", values: [1] }]);
    expect(history.predictions).toEqual([[]]);
  });
});

const experiment = (id: string) => ({ id, name: `experiment ${id}` });
const model = (id: string, target: object, loss: string, derivedInto: object[] = []) => {
  const steps = { ...STEPS, columns: STEPS.columns.map((c) => (c.name === "loss" ? { ...c, longName: loss } : c)) };
  return {
    id,
    name: id,
    derivedFrom: [
      { id: "p", fit: null, output: { id: "m", residents: [{ __typename: "NeuronModel" }] } },
      { id: "s", fit: { optimizer: "adam", loss: 1, steps: 2 }, output: { id: "f", residents: [] } },
      { id: "t", fit: null, output: { id: "g", residents: [{ __typename: "DataArray" }, target] } },
    ],
    derivedInto: [{ ...steps, __typename: "TableDataset" }, ...derivedInto],
  } as unknown as FittedModelFragment;
};
const RECORDING = { __typename: "ArrayDataset", id: "7", name: "a recording" };
const CURVE = { ...table([["x", null], ["y", null]]), __typename: "TableDataset", id: "7" };

describe("a model's fit", () => {
  it("takes any dataset as the target", () => {
    expect(fitOf(model("a", RECORDING, "MSE"))).toMatchObject({ targets: [{ name: "a recording" }], target: null });
    expect(fitOf(model("a", CURVE, "MSE"))!.target!.id).toBe("7");
  });

  it("shows the experiment the fitter drew, not a later look at one trace", () => {
    const kept = [{ experiments: [experiment("12"), experiment("9")] }, { experiments: [experiment("9")] }];
    expect(comparisonOf(kept)!.id).toBe("9");
    expect(comparisonOf([{ experiments: [experiment("12"), experiment("9")] }])!.id).toBe("9");
    expect(comparisonOf([{ experiments: [] }])).toBeNull();
  });

  it("compares only fits with one loss and one target", () => {
    const fits = [
      model("a", RECORDING, "MSE"),
      model("b", CURVE, "MSE"), // a table with the recording's id is another target
      model("c", RECORDING, "MSE"),
      model("d", RECORDING, "Likelihood"),
    ];
    expect(comparableFits(fits).map((g) => g.models.map((m) => m.id))).toEqual([["a", "c"], ["b"], ["d"]]);
  });
});
