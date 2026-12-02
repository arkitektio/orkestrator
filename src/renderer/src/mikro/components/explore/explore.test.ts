import { describe, expect, it } from "vitest";
import { combineControls, distancesFrom, exploreGraph, hidesAnything, rootUnfolded, sameGraph } from "./explore";

/** a → root → b → c, and d → b. */
const graph = () => ({
  root: "root",
  nodes: { a: 1, root: 2, b: 3, c: 4, d: 5 } as Record<string, number>,
  edges: {
    ar: { source: "a", target: "root" },
    rb: { source: "root", target: "b" },
    bc: { source: "b", target: "c" },
    db: { source: "d", target: "b" },
  },
});

describe("exploreGraph", () => {
  it("keeps whatever else the graph carries, and only what is drawn", () => {
    const { graph: drawn } = exploreGraph({ ...graph(), extra: "kept" }, rootUnfolded("root"));
    expect(drawn.extra).toBe("kept");
    expect(Object.keys(drawn.nodes).sort()).toEqual(["a", "b", "root"]);
    expect(sameGraph(drawn, exploreGraph(graph(), rootUnfolded("root")).graph)).toBe(false);
  });
});

describe("distancesFrom", () => {
  it("steps along edges either way", () => {
    expect(Object.fromEntries(distancesFrom(graph()))).toEqual({ root: 0, a: 1, b: 1, c: 2, d: 2 });
  });
});

describe("hidesAnything", () => {
  it("is true for a folded side that hides or has more to load", () => {
    const { sides } = exploreGraph(graph(), rootUnfolded("root"));
    expect(hidesAnything(sides.b, () => null)).toBe(true);
    expect(hidesAnything(sides.root, () => null)).toBe(false);
    expect(hidesAnything(sides.a, () => "more")).toBe(true);
    expect(hidesAnything(sides.a, () => "capped")).toBe(false);
  });
});

describe("combineControls", () => {
  it("unfolds while anything is left to unfold, then folds, and sums the counts", () => {
    expect(
      combineControls([
        { action: "fold", count: 2, capped: false },
        { action: "unfold", count: 1, capped: false },
        { action: "unfold", count: 3, capped: false },
      ]),
    ).toEqual({ action: "unfold", count: 4, capped: false });
    expect(combineControls([{ action: "fold", count: 2, capped: false }, null])).toEqual({ action: "fold", count: 2, capped: false });
    expect(combineControls([null, { action: "capped", count: 0, capped: true }])).toEqual({ action: "capped", count: 0, capped: true });
    expect(combineControls([null, null])).toBeNull();
  });
});
