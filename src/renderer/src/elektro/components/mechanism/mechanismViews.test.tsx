// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { compileMechanism, type MechanismDefinition, nominalScope } from "../../lib/mechanismEval";
import fixtures from "../../lib/mechanismEval.fixtures.json";
import { Equations } from "./Equations";
import { ExprMath } from "./MathExpr";
import { SchemeDiagram } from "./SchemeDiagram";
import { Smoothness } from "./Smoothness";

const mechanisms = fixtures.mechanisms as unknown as { name: string; definition: MechanismDefinition }[];
const hh = mechanisms.find((m) => m.name === "hh")!.definition;

const scheme: MechanismDefinition = {
  name: "kin",
  parameters: [{ name: "gbar", dimension: "conductance_density", default: 0.01 }],
  constants: [],
  ions: [{ species: "k", valence: 1, reads: ["erev"], writes_current: true }],
  states: [
    { name: "C1", dimension: "dimensionless", initial: "1" },
    { name: "C2", dimension: "dimensionless", initial: "0" },
    { name: "O", dimension: "dimensionless", initial: "0" },
  ],
  time_derivatives: [],
  kinetic_schemes: [
    {
      name: "chan",
      states: ["C1", "C2", "O"],
      transitions: [
        { source: "C1", target: "C2", forward: "0.1 * exp(v / 20)", reverse: "0.05 * exp(-v / 20)" },
        { source: "C2", target: "O", forward: "0.2", reverse: "0.02" },
      ],
    },
  ],
  derived: [],
  conditional: [{ name: "tau_x", dimension: "time", cases: [{ condition: "v < -40", value: "1" }, { value: "2" }] }],
  currents: [{ ion: "k", value: "gbar * O * (v - ek)" }],
  exposures: [],
};

describe("mechanism views", () => {
  it("typesets fractions, powers and exp", () => {
    const { container } = render(<ExprMath text="alpha_m / (alpha_m + beta_m) ** 2 * exp(-v / 10)" />);
    expect(container.querySelector(".katex .mfrac")).not.toBeNull();
    expect(container.querySelector(".katex-error")).toBeNull();
    expect(container.textContent).toContain("α");
  });

  it("falls back to the text when an expression does not parse", () => {
    const { container } = render(<ExprMath text="max(a, b)" />);
    expect(container.querySelector("code")?.textContent).toBe("max(a, b)");
  });

  it("renders every fixture's equations", () => {
    for (const m of mechanisms) {
      const { container, unmount } = render(<Equations definition={m.definition} />);
      expect(container.querySelectorAll(".katex").length).toBeGreaterThan(0);
      expect(container.querySelector(".katex-error"), m.name).toBeNull();
      unmount();
    }
  });

  it("draws a kinetic scheme and its conditional", () => {
    const { container } = render(<Equations definition={scheme} />);
    expect(container.querySelector(".katex-error")).toBeNull();
    // The transitions' harpoons and the conditional's cases, in KaTeX's MathML copy.
    expect(container.innerHTML).toContain("⇌");
    expect(container.querySelector(".katex mtable")).not.toBeNull();
    const m = compileMechanism(scheme);
    const diagram = render(<SchemeDiagram m={m} scope={nominalScope(scheme)} />);
    expect(diagram.container.querySelectorAll("circle").length).toBeGreaterThanOrEqual(3);
  });

  it("reports the conditional's jump", () => {
    const m = compileMechanism(scheme);
    const { container } = render(<Smoothness m={m} scope={nominalScope(scheme)} />);
    expect(container.textContent).toMatch(/tau_x changes case at V = -40 mV and jumps by 1/);
  });

  it("says when hh is smooth", () => {
    const { container } = render(<Smoothness m={compileMechanism(hh)} scope={nominalScope(hh)} />);
    expect(container.textContent).toMatch(/Smooth in V/);
  });
});
