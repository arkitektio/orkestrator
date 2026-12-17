import { describe, expect, it } from "vitest";
import { type ExplorableGraph, rootUnfolded, setUnfolded } from "./explore";
import { foldsAway } from "./useExploration";

/** root → a → a1, root → b. */
const graph: ExplorableGraph = {
  root: "root",
  nodes: { root: {}, a: {}, a1: {}, b: {} },
  edges: {
    "root>a": { source: "root", target: "a" },
    "a>a1": { source: "a", target: "a1" },
    "root>b": { source: "root", target: "b" },
  },
};
const initial = rootUnfolded("root");
const withA = setUnfolded(initial, "a", "both", true);

describe("foldsAway", () => {
  it("folds the tile unfolded before when another branch is clicked", () => {
    expect(foldsAway(graph, withA, "a", ["b"], initial)).toEqual(initial);
  });

  it("keeps it when what is clicked hangs off it", () => {
    expect(foldsAway(graph, withA, "a", ["a1"], initial)).toBe(withA);
  });

  it("never folds the start, nor the tile clicked again", () => {
    expect(foldsAway(graph, initial, "root", ["b"], initial)).toBe(initial);
    expect(foldsAway(graph, withA, "a", ["a"], initial)).toBe(withA);
    expect(foldsAway(graph, withA, null, ["b"], initial)).toBe(withA);
  });
});
