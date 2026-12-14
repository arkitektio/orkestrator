import { describe, expect, it } from "vitest";

import { restacked } from "./layerOrder";

describe("restacked", () => {
  const all = ["a", "b", "c", "d"];

  it("moves a layer among all of them", () => {
    expect(restacked(all, all, "a", 2)).toEqual(["b", "c", "a", "d"]);
    expect(restacked(all, all, "d", 0)).toEqual(["d", "a", "b", "c"]);
  });

  it("places a move among the shown ones next to the shown layer it now follows", () => {
    // Only a, c and d shown: c dragged before a lands before a, b stays where it was.
    expect(restacked(all, ["a", "c", "d"], "c", 0)).toEqual(["c", "a", "b", "d"]);
    // a dragged after c lands right after c.
    expect(restacked(all, ["a", "c", "d"], "a", 1)).toEqual(["b", "c", "a", "d"]);
  });

  it("sends nothing when nothing moves", () => {
    expect(restacked(all, all, "b", 1)).toBeNull();
    expect(restacked(all, all, "x", 0)).toBeNull();
  });
});
