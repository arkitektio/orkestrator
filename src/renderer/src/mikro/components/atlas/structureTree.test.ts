import { describe, expect, it } from "vitest";
import { buildStructureTree, structureColumns, structureSql } from "./structureTree";

const COLUMNS = [
  { name: "i", role: "COORDINATE", axisType: "INDEX" },
  { name: "acronym", role: "LABEL" },
  { name: "name", role: "ATTRIBUTE" },
  { name: "color", role: "ATTRIBUTE" },
  { name: "parent", role: "PARENT" },
];

describe("structure tree", () => {
  it("reads key, label and parent off the table's declared roles", () => {
    expect(structureColumns(COLUMNS)).toEqual({ key: "i", label: "acronym", name: "name", color: "color", parent: "parent" });
    expect(structureSql([{ name: "region", role: "COORDINATE", axisType: "INDEX" }], "s3://b/k")).toBe(
      `SELECT "region" AS k, NULL AS acronym, NULL AS name, NULL AS color, NULL AS parent FROM read_parquet('s3://b/k')`,
    );
  });

  it("walks the PARENT column: subtrees for claims, ancestors for the trail", () => {
    const tree = buildStructureTree([
      { k: 1089n, acronym: "HPF", name: "Hippocampal formation", color: "#7ed04b", parent: null },
      { k: 382n, acronym: "CA1", name: "Field CA1", color: null, parent: 1089n },
      { k: 391n, acronym: "CA1sp", name: "CA1 pyramidal", color: null, parent: 382n },
      { k: 463n, acronym: "CA3", name: "Field CA3", color: null, parent: 1089n },
    ]);
    expect(tree.roots.map((s) => s.acronym)).toEqual(["HPF"]);
    expect(tree.childrenOf(1089).map((s) => s.acronym)).toEqual(["CA1", "CA3"]);
    expect(tree.subtree([382])).toEqual([382, 391]);
    expect(tree.ancestors(391).map((s) => s.acronym)).toEqual(["CA1", "HPF"]);
  });
});
