import { describe, expect, it } from "vitest";

import { correspondAxes, identityBetween, planDraftEdge } from "../math/draftEdge";
import { identity, type Mat4 } from "../math/mat4";
import { adoptPlacement, stageScenes, stagingSideOf } from "./stagingScene";

const axis = (name: string, type = "SPACE") => ({ name, type });
// A: a physical (t, z, y, x) world. B: a pixel grid naming its axes its own way.
const fixed = { axes: [axis("t", "TIME"), axis("z"), axis("y"), axis("x")], spatial: ["x", "y", "z"] };
const moving = { axes: [axis("c", "CHANNEL"), axis("row"), axis("col")], spatial: ["col", "row", null] };
const correspondence = correspondAxes({ fixed, moving });

describe("which axis is drawn along which", () => {
  it("pairs spatial axes by slot, whatever they are called", () => {
    expect(correspondence.pairs).toEqual([
      { moving: "col", fixed: "x" },
      { moving: "row", fixed: "y" },
    ]);
    expect(correspondence.unmatched).toEqual(["c"]);
  });

  it("pairs any other axis with its namesake of the same type only", () => {
    const both = correspondAxes({
      fixed,
      moving: { axes: [axis("t", "TIME"), axis("y"), axis("x")], spatial: ["x", "y", null] },
    });
    expect(both.pairs).toContainEqual({ moving: "t", fixed: "t" });
    const mistyped = correspondAxes({
      fixed,
      moving: { axes: [axis("t", "CHANNEL"), axis("y"), axis("x")], spatial: ["x", "y", null] },
    });
    expect(mistyped.unmatched).toEqual(["t"]);
  });
});

describe("the moving side's layers in the fixed side's picture", () => {
  const placement = {
    matrix: [
      [1, 0, 0, 0],
      [0, 2, 0, 5],
      [0, 0, 3, 7],
    ],
    inputAxes: ["c", "row", "col"],
    outputAxes: ["c", "row", "col"],
    total: true,
    fields: [],
  };

  it("renames the destination axes and drops the rows with no counterpart", () => {
    const adopted = adoptPlacement(placement, correspondence, ["t", "z", "y", "x"]);
    expect(adopted.outputAxes).toEqual(["y", "x"]);
    expect(adopted.matrix).toEqual([
      [0, 2, 0, 5],
      [0, 0, 3, 7],
    ]);
    expect(adopted.inputAxes).toEqual(["c", "row", "col"]);
    expect(adopted.total).toBe(false);
  });

  it("gives every layer an unsaved id that says its side, though both previews count from -1", () => {
    const scene = (name: string, asAffine: typeof placement | null) => ({
      id: "-1",
      name,
      worldCoordinateSystem: { axes: fixed.axes },
      layers: [{ id: "-1", asAffine }],
    });
    const staged = stageScenes({
      fixed: scene("A", null),
      moving: scene("B", placement),
      correspondence,
      id: "staging",
      name: "B in A",
    });
    expect(staged.layers.map((layer) => layer.id)).toEqual(["staged:fixed:-1", "staged:moving:-1"]);
    expect(staged.layers.map((layer) => stagingSideOf(layer.id))).toEqual(["fixed", "moving"]);
    expect(staged.layers[0].asAffine).toBeNull();
    expect(staged.layers[1].asAffine?.outputAxes).toEqual(["y", "x"]);
    expect(staged.id).toBe("staging");
  });
});

describe("the draft as an edge from the moving system to the fixed one", () => {
  const plan = (delta: Mat4) =>
    planDraftEdge({
      delta,
      correspondence,
      worldSpatial: ["x", "y", "z"],
      inputOrder: ["c", "row", "col"],
      outputOrder: ["t", "z", "y", "x"],
    });

  it("an untouched draft is the identity it was drawn as", () => {
    const result = plan(identity());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.affine).toEqual({
      inputAxes: ["row", "col"],
      outputAxes: ["y", "x"],
      matrix: [
        [1, 0, 0],
        [0, 1, 0],
      ],
    });
    expect(result.transform.parts[0].kind).toBe("AFFINE");
  });

  it("carries a scale and a move onto the named axes", () => {
    // x' = 2x + 10, y' = 3y − 4.
    const delta: Mat4 = [
      [2, 0, 0, 10],
      [0, 3, 0, -4],
      [0, 0, 1, 0],
      [0, 0, 0, 1],
    ];
    const result = plan(delta);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const at = (output: string, input: string | null) =>
      result.affine.matrix[result.affine.outputAxes.indexOf(output)][
        input === null ? result.affine.inputAxes.length : result.affine.inputAxes.indexOf(input)
      ];
    expect(at("x", "col")).toBe(2);
    expect(at("x", null)).toBe(10);
    expect(at("y", "row")).toBe(3);
    expect(at("y", null)).toBe(-4);
    expect(at("x", "row")).toBe(0);
  });

  it("a move out of the plane gives the flat data a place along z", () => {
    const delta: Mat4 = [
      [1, 0, 0, 0],
      [0, 1, 0, 0],
      [0, 0, 1, 6],
      [0, 0, 0, 1],
    ];
    const result = plan(delta);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const row = result.affine.matrix[result.affine.outputAxes.indexOf("z")];
    expect(row.at(-1)).toBe(6);
    expect(row.slice(0, -1).every((value) => value === 0)).toBe(true);
  });

  it("refuses a draft that collapses an axis", () => {
    const flat: Mat4 = [
      [0, 0, 0, 0],
      [0, 1, 0, 0],
      [0, 0, 1, 0],
      [0, 0, 0, 1],
    ];
    expect(plan(flat).ok).toBe(false);
  });

  it("the identity is square over the paired axes", () => {
    expect(identityBetween(correspondence.pairs).matrix).toEqual([
      [1, 0, 0],
      [0, 1, 0],
    ]);
  });
});
