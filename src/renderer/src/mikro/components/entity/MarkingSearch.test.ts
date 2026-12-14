// @vitest-environment jsdom
// The graphql module MarkingSearch pulls in reaches `window` at import time.
import { describe, expect, it } from "vitest";
import { structuresInLink } from "./MarkingSearch";

describe("structuresInLink", () => {
  it("opens the Entities page on Structures, contained by the place", () => {
    const url = new URL(structuresInLink("125"), "http://app");
    expect(url.pathname).toBe("/mikro/entities");
    expect(url.searchParams.get("category")).toBe("STRUCTURE");
    expect(url.searchParams.get("within")).toBe("125");
  });
});
