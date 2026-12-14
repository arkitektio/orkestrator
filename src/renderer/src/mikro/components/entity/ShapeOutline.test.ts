// @vitest-environment jsdom
// The graphql module ShapeOutline pulls in reaches `window` at import time.
import { describe, expect, it } from "vitest";
import { planeOf } from "./ShapeOutline";

describe("planeOf", () => {
  it("reads a stored vertex back to front: [y, x] and [z, y, x] are both x, y", () => {
    expect(planeOf([[2, 1]])).toEqual([[1, 2]]);
    expect(planeOf([[9, 2, 1]])).toEqual([[1, 2]]);
  });

  it("drops what has no place on the plane", () => {
    expect(planeOf([[5], [4, 3]])).toEqual([[3, 4]]);
  });
});
