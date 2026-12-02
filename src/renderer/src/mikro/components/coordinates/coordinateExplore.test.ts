import { describe, expect, it } from "vitest";
import { exploreGraph } from "../explore/explore";
import {
  CoordinateAnswer,
  coordinateWalkState,
  initialCoordinates,
  mergeCoordinates,
  toCoordinateGraph,
} from "./coordinateExplore";

const system = (id: string) => ({ id, name: id, residents: [], axes: [] });
const transformation = (id: string, input: string | null, output: string | null) => ({
  id,
  input: input ? { id: input } : null,
  output: output ? { id: output } : null,
});

/** grid → physical → stage ← tile, walked two hops from grid; plus one edge with no output. */
const answer = (): CoordinateAnswer =>
  ({
    root: system("grid"),
    systems: ["grid", "physical", "stage"].map(system),
    transformations: [
      transformation("t1", "grid", "physical"),
      transformation("t2", "physical", "stage"),
      transformation("t3", "grid", null),
    ],
  }) as unknown as CoordinateAnswer;

describe("initialCoordinates", () => {
  it("counts every space short of the last ring as walked, and opens them unfolded", () => {
    const { state, unfolded } = initialCoordinates(answer(), 2);
    expect(Object.keys(unfolded).sort()).toEqual(["grid", "physical"]);
    expect(coordinateWalkState(state, "physical")).toBeNull();
    expect(coordinateWalkState(state, "stage")).toBe("more");
    expect(Object.keys(state.broken)).toEqual(["t3"]);
    // The whole first walk is drawn.
    expect(Object.keys(exploreGraph(state, unfolded).graph.nodes).sort()).toEqual(["grid", "physical", "stage"]);
  });

  it("walked everything when the page walked the whole component", () => {
    expect(coordinateWalkState(initialCoordinates(answer(), null).state, "stage")).toBeNull();
  });
});

describe("mergeCoordinates", () => {
  it("adds what is new, keeps what it had, and is the same state when nothing is", () => {
    const { state } = initialCoordinates(answer(), 2);
    const fromStage = {
      root: system("stage"),
      systems: ["stage", "physical", "tile"].map(system),
      transformations: [transformation("t2", "physical", "stage"), transformation("t4", "tile", "stage")],
    } as unknown as CoordinateAnswer;
    const merged = mergeCoordinates(state, fromStage, ["stage"]);
    expect(merged.root).toBe("grid");
    expect(merged.nodes.physical).toBe(state.nodes.physical);
    expect(merged.edges.t2).toBe(state.edges.t2);
    expect(merged.edges.t4).toMatchObject({ source: "tile", target: "stage" });
    expect(coordinateWalkState(merged, "stage")).toBeNull();
    expect(mergeCoordinates(merged, fromStage, ["stage"])).toBe(merged);
    expect(toCoordinateGraph(merged).transformations.map((t) => t.id).sort()).toEqual(["t1", "t2", "t4"]);
  });
});
