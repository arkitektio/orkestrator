import { describe, expect, it } from "vitest";
import { KindCategory, ParameterType, RoleDirection } from "../../api/graphql";
import { blankDeclaration, type DeclarationRow, declarationsOf } from "../../forms/entity/ParameterDeclarations";
import { BOOKING_DEFAULTS, blankRole, countOf, durationOf, protocolValuesOf, rolesOf, setupNeedOf } from "./protocolForm";

describe("protocol form", () => {
  it("starts a new protocol with one subject, admitting the kind it is written for", () => {
    expect(protocolValuesOf().roles).toEqual([blankRole({ key: "subject" })]);
    const made = protocolValuesOf(null, { entity: "1", kind: { id: "7", key: "Mouse", label: "Mouse", category: KindCategory.Specimen } });
    expect(made.roles[0]!.kinds).toEqual([{ id: "7", key: "Mouse", label: "Mouse" }]);
    expect(rolesOf(made.roles)[0]!.kinds).toEqual(["7"]);
  });

  it("reads a count as what people mean", () => {
    expect(countOf({ min: "1", max: "1" })).toBe("one");
    expect(countOf({ min: "1", max: "" })).toBe("some");
    expect(countOf({ min: "0", max: "" })).toBe("any");
    expect(countOf({ min: "2", max: "4" })).toBe("custom");
  });

  it("sends named roles only, with an open maximum left out", () => {
    expect(
      rolesOf([blankRole({ key: " slice ", direction: RoleDirection.Out, category: KindCategory.Specimen, min: "1", max: "" }), blankRole()]),
    ).toEqual([{ key: "slice", direction: RoleDirection.Out, kinds: [], categories: [KindCategory.Specimen], min: 1, max: undefined, parameters: [] }]);
  });

  it("keeps a unit and bounds only on a number, and choices only on a choice", () => {
    const row = (over: Partial<DeclarationRow>): DeclarationRow => ({ ...blankDeclaration(), ...over });
    const wt = { value: "WT", label: "wild type", description: "" };
    expect(
      declarationsOf([
        row({ key: "volume", type: ParameterType.Float, unit: "µl", min: "0", max: " 50 ", choices: [wt] }),
        row({ key: "note", type: ParameterType.String, unit: "µl", min: "1", label: " Note ", description: "free text" }),
        row({ key: "genotype", type: ParameterType.Choice, choices: [wt, { value: " KO ", label: "", description: "knock-out" }, { value: "", label: "x", description: "" }, wt] }),
        row({ key: "", type: ParameterType.Int }),
      ]),
    ).toEqual([
      { key: "volume", type: ParameterType.Float, label: undefined, description: undefined, unit: "µl", choices: undefined, min: 0, max: 50 },
      { key: "note", type: ParameterType.String, label: "Note", description: "free text", unit: undefined, choices: undefined, min: undefined, max: undefined },
      {
        key: "genotype",
        type: ParameterType.Choice,
        label: undefined,
        description: undefined,
        unit: undefined,
        // Blank values left out, each value once.
        choices: [
          { value: "WT", label: "wild type", description: undefined },
          { value: "KO", label: undefined, description: "knock-out" },
        ],
        min: undefined,
        max: undefined,
      },
    ]);
  });

  it("refuses a bound that is not a number, or a range upside down", () => {
    const row = (over: Partial<DeclarationRow>): DeclarationRow => ({ ...blankDeclaration(), key: "age", type: ParameterType.Int, ...over });
    expect(() => declarationsOf([row({ min: "ten" })])).toThrow(/lowest value of age is a number/);
    expect(() => declarationsOf([row({ min: "10", max: "2" })])).toThrow(/lowest value of age is above its highest/);
  });
});

describe("booking", () => {
  it("reads minutes, or none", () => {
    expect(durationOf("90")).toBe(90);
    expect(durationOf(" 45 ")).toBe(45);
    expect(durationOf("")).toBeNull();
    expect(durationOf("0")).toBeNull();
    expect(durationOf("soon")).toBeNull();
  });
  it("says what it runs on: no setup, any setup, or some", () => {
    expect(setupNeedOf({ ...BOOKING_DEFAULTS })).toBeNull();
    expect(setupNeedOf({ ...BOOKING_DEFAULTS, runsOnSetup: true })).toEqual({ setups: [], categories: [] });
    expect(setupNeedOf({ ...BOOKING_DEFAULTS, runsOnSetup: true, setups: ["4"], setupCategories: [" vibratome ", ""] })).toEqual({ setups: ["4"], categories: ["vibratome"] });
  });
  it("starts a new protocol with no setup and no duration", () => {
    expect(protocolValuesOf()).toMatchObject(BOOKING_DEFAULTS);
  });
});
