import { blankDeclaration } from "../../forms/entity/ParameterDeclarations";
import { describe, expect, it } from "vitest";
import { BehaviourType, ParameterType } from "../../api/graphql";
import { behaviourInputOf, blankBehaviour, columnFor, filledColumn } from "./schemaDraft";

const col = (key: string, type: ParameterType) => ({ ...blankDeclaration(), key, type });

describe("columnFor", () => {
  it("uses the default column when the kind has it, of the right sort and free", () => {
    const columns = [col("expires_on", ParameterType.Date)];
    expect(columnFor(BehaviourType.Expires, columns, new Set())).toEqual({ key: "expires_on", columns });
  });

  it("adds a new column when the default is of another sort", () => {
    const made = columnFor(BehaviourType.Expires, [col("expires_on", ParameterType.String)], new Set());
    expect(made.key).toBe("expires_on_2");
    expect(made.columns.at(-1)).toEqual(col("expires_on_2", ParameterType.Date));
  });

  it("adds a new column when another behaviour fills the default", () => {
    const made = columnFor(BehaviourType.Binds, [col("binds", ParameterType.Kinds)], new Set(["binds"]));
    expect(made.key).toBe("binds_2");
  });
});

describe("behaviourInputOf", () => {
  it("sends each its own with its column", () => {
    const d = { ...blankBehaviour(BehaviourType.Expires), each: true, attribute: "expires on" };
    expect(behaviourInputOf(d, "Lot")).toEqual({ each: { type: BehaviourType.Expires, attribute: "expires_on" } });
    expect(filledColumn(d)).toBe("expires_on");
  });

  it("refuses what its type needs, in a sentence", () => {
    expect(() => behaviourInputOf(blankBehaviour(BehaviourType.Binds), "Antibody")).toThrow("Pick what Antibody binds.");
    expect(() => behaviourInputOf({ ...blankBehaviour(BehaviourType.Storable), temperature: "cold" }, "Lot")).toThrow(/number/);
  });

  it("keeps storage as said once for the kind", () => {
    expect(behaviourInputOf({ ...blankBehaviour(BehaviourType.Storable), temperature: "-20", note: " dark " }, "Lot")).toEqual({
      storable: { temperature: -20, note: "dark" },
    });
  });

  it("does not fill a column for relations", () => {
    expect(filledColumn({ type: BehaviourType.Relates, each: true, attribute: "x" })).toBeUndefined();
  });
});
