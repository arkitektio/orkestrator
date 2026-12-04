import { describe, expect, it } from "vitest";
import { PreferredView } from "@/mikro/api/graphql";
import { resolvePreferredDisplayMode, viewToPreferredView } from "../camera/preferredView";
import { layoutForPreferredView } from "./sceneLayout";

describe("the quad as a preferred view", () => {
  it("opens a QUAD scene in the quad, everything else in one view", () => {
    expect(layoutForPreferredView(PreferredView.Quad)).toBe("quad");
    expect(layoutForPreferredView(PreferredView.ThreeD)).toBe("single");
    expect(layoutForPreferredView(PreferredView.Auto)).toBe("single");
    expect(layoutForPreferredView(null)).toBe("single");
  });

  it("draws a QUAD scene in 3D where only one view is shown (its scope is the 3D panel)", () => {
    expect(resolvePreferredDisplayMode(PreferredView.Quad)).toBe("3D");
  });

  it("pins what is on screen", () => {
    expect(viewToPreferredView("quad", "3D")).toBe(PreferredView.Quad);
    expect(viewToPreferredView("single", "3D")).toBe(PreferredView.ThreeD);
    expect(viewToPreferredView("single", "2D")).toBe(PreferredView.TwoD);
  });
});
