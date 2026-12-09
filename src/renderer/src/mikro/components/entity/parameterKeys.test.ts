import { describe, expect, it } from "vitest";
import { ParameterType } from "../../api/graphql";
import { attributeText, keyLabel, keyOf } from "./parameterKeys";

describe("parameter keys", () => {
  it("turns what was typed into a key the server takes", () => {
    expect(keyOf("is ugly")).toBe("is_ugly");
    expect(keyOf("  Date of birth ")).toBe("Date_of_birth");
    expect(keyOf("2nd dose (µl)")).toBe("nd_dose_l");
    expect(keyOf("volume")).toBe("volume");
    expect(keyOf("  ")).toBe("");
    expect(/^[A-Za-z][A-Za-z0-9_]*$/.test(keyOf("weight, g!"))).toBe(true);
  });

  it("reads a key back as words", () => {
    expect(keyLabel("date_of_birth")).toBe("date of birth");
  });

  it("reads a value as a cell shows it", () => {
    expect(attributeText({ type: ParameterType.Bool, unit: null }, true)).toBe("yes");
    expect(attributeText({ type: ParameterType.Bool, unit: null }, false)).toBe("no");
    expect(attributeText({ type: ParameterType.Float, unit: "g" }, 21.5)).toBe("21.5 g");
    expect(attributeText({ type: ParameterType.String, unit: null }, null)).toBe("");
    expect(attributeText({ type: ParameterType.Int, unit: null }, 0)).toBe("0");
  });
});

describe("attributeText of a kind's own columns", () => {
  it("writes peaks as excitation → emission, or emission alone", () => {
    expect(attributeText({ type: ParameterType.Peaks, unit: null }, { excitation: 495, emission: 519 })).toBe("495 → 519 nm");
    expect(attributeText({ type: ParameterType.Peaks, unit: null }, { emission: 519 })).toBe("519 nm");
  });
});
