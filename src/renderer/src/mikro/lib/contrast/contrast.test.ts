import { describe, expect, it } from "vitest";
import { type ContrastLike, contrastBrief, contrastTitle } from "./contrastText";
import { isHounsfield } from "./hounsfield";

const of = (more: object) =>
  ({ weighting: null, undecided: null, suppressed: [], ...more }) as unknown as ContrastLike;

describe("contrastTitle", () => {
  it("names the weighting, and a fluid-suppressed T2 a FLAIR", () => {
    expect(contrastTitle(of({ weighting: "T1" }), { quantity: "MAGNITUDE" })).toBe("T1-weighted");
    expect(contrastTitle(of({ weighting: "T2", suppressed: ["FLUID", "FAT"] }), null)).toBe("T2-FLAIR, fat suppressed");
    expect(contrastTitle(of({}), null)).toBe("Weighting unclear");
  });
  it("calls values of their own by what they are", () => {
    expect(contrastTitle(of({ weighting: "T2_STAR" }), { quantity: "PHASE", unit: "rad" })).toBe("Phase, rad");
    expect(contrastTitle(null, null)).toBeNull();
  });
});

describe("contrastBrief", () => {
  it("keeps the settings that made it so", () => {
    const mr = { repetitionTime: "500 ms", echoTime: "10 ms", flipAngle: "90 deg", bValue: "1000 s/mm**2" };
    expect(contrastBrief(of({ weighting: "T1", ...mr }))).toBe("TR 500 ms · TE 10 ms");
    expect(contrastBrief(of({ weighting: "DIFFUSION", ...mr }))).toBe("b 1000 s/mm²");
    expect(contrastBrief(of({ weighting: "ATTENUATION", tubeVoltage: "120 kV" }))).toBe("120 kV");
  });
});

describe("isHounsfield", () => {
  it("takes it only when it is said", () => {
    expect(isHounsfield({ quantity: "ATTENUATION", unit: "HU" })).toBe(true);
    expect(isHounsfield({ quantity: "ATTENUATION", unit: "hounsfield_unit" })).toBe(true);
    expect(isHounsfield({ quantity: "ATTENUATION", unit: "1/cm" })).toBe(false);
    expect(isHounsfield({ quantity: "ATTENUATION" })).toBe(false);
  });
});
