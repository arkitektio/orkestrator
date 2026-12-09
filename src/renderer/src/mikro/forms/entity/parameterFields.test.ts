import { describe, expect, it } from "vitest";
import { ParameterType, type ParameterFragment } from "../../api/graphql";
import { parameterValues, peaksOf, rawValues } from "./parameterFields";

const spec = (key: string, type: ParameterType) => ({ key, type, unit: null, choices: null }) as ParameterFragment;

describe("columns of kinds and peaks", () => {
  const specs = [spec("bears", ParameterType.Kinds), spec("peaks", ParameterType.Peaks)];

  it("sends kinds as ids and peaks as numbers", () => {
    expect(parameterValues(specs, [["12", "40"], "495 → 519"])).toEqual({ bears: ["12", "40"], peaks: { excitation: 495, emission: 519 } });
    expect(parameterValues(specs, [[], "519"])).toEqual({ peaks: { emission: 519 } });
  });

  it("reads them back into the form", () => {
    expect(rawValues(specs, { bears: [12], peaks: { excitation: 495, emission: 519 } })).toEqual([["12"], "495, 519"]);
  });

  it("refuses peaks it cannot read", () => {
    expect(() => peaksOf("a lot", "peaks")).toThrow("peaks is its peaks in nm");
    expect(() => peaksOf("1, 2, 3", "peaks")).toThrow();
  });
});
