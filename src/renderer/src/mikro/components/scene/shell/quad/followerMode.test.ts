import { describe, expect, it } from "vitest";
import { followerModeOf } from "./QuadFollowerMirror";

describe("what a slice panel does in the 3D panel's mode", () => {
  it("navigates and probes as the 3D panel does", () => {
    expect(followerModeOf("NAVIGATE", "mesh")).toBe("NAVIGATE");
    expect(followerModeOf("PROBE", "mask")).toBe("PROBE");
  });

  it("draws a mask, and only a mask: a mesh design leaves it navigating", () => {
    expect(followerModeOf("DESIGN", "mask")).toBe("DESIGN");
    expect(followerModeOf("DESIGN", "mesh")).toBe("NAVIGATE");
    expect(followerModeOf("ANNOTATE", "mask")).toBe("NAVIGATE");
  });
});
