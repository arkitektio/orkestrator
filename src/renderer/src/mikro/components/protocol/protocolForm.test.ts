import { describe, expect, it } from "vitest";
import { KindCategory, ParameterType, RoleDirection } from "../../api/graphql";
import { declarationsOf } from "../../forms/entity/ParameterDeclarations";
import { blankRole, countOf, protocolValuesOf, rolesOf } from "./protocolForm";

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

  it("keeps a unit only on a number, and choices only on a choice", () => {
    expect(
      declarationsOf([
        { key: "volume", type: ParameterType.Float, unit: "µl", choices: "a, b" },
        { key: "note", type: ParameterType.String, unit: "µl", choices: "" },
        { key: "genotype", type: ParameterType.Choice, unit: "", choices: "WT, KO" },
        { key: "", type: ParameterType.Int, unit: "", choices: "" },
      ]),
    ).toEqual([
      { key: "volume", type: ParameterType.Float, unit: "µl", choices: undefined },
      { key: "note", type: ParameterType.String, unit: undefined, choices: undefined },
      { key: "genotype", type: ParameterType.Choice, unit: undefined, choices: [{ value: "WT" }, { value: "KO" }] },
    ]);
  });
});
