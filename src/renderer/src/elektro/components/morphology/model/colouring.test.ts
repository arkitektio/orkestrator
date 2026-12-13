import { describe, expect, it } from "vitest";
import { compartmentSwatch, compartmentTokens } from "./colouring";

describe("compartmentTokens", () => {
  it("gives conventional compartments the same palette colour in every model", () => {
    const tokens = compartmentTokens(["dend", "soma", "axon", "apical"]);
    expect(Object.fromEntries(tokens)).toEqual({
      soma: "chart-3",
      axon: "spectrum-orange",
      apical: "spectrum-violet",
      dend: "spectrum-cyan",
    });
  });

  it("gives the rest the next free colour, in order, and never two the same while colours last", () => {
    const tokens = compartmentTokens(["soma", "basalDend", "custom1", "custom2", "custom1"]);
    expect(tokens.get("basalDend")).toBe("spectrum-cyan");
    expect(tokens.get("custom1")).toBe("spectrum-green");
    expect(tokens.get("custom2")).toBe("spectrum-blue");
    expect(new Set(tokens.values()).size).toBe(tokens.size);
  });

  it("does not hand one named colour to two compartments", () => {
    const tokens = compartmentTokens(["dend", "basal"]);
    expect(tokens.get("dend")).toBe("spectrum-cyan");
    expect(tokens.get("basal")).not.toBe("spectrum-cyan");
  });

  it("draws a DOM swatch from the token", () => {
    expect(compartmentSwatch("chart-3")).toBe("var(--color-chart-3)");
    expect(compartmentSwatch(undefined)).toBeUndefined();
  });
});
