import { describe, expect, it } from "vitest";
import { steadyState, voltageClamp } from "./mechanismAnalysis";
import { compile, compileMechanism, evaluateDerived, type MechanismDefinition, nominalScope, type Scope } from "./mechanismEval";
import fixtures from "./mechanismEval.fixtures.json";

type Case = {
  inputs: Scope;
  derived: Record<string, (number | null)[]>;
  ode: Record<string, (number | null)[]>;
  currents: Record<string, (number | null)[]>;
};
const mechanisms = fixtures.mechanisms as unknown as { name: string; definition: MechanismDefinition; cases: Case[] }[];

/** numpy's value, null where it was not finite. */
const close = (got: number, want: number | null, what: string) => {
  if (want === null) return expect(Number.isFinite(got), `${what}: ${got} should not be finite`).toBe(false);
  const tol = 1e-9 * Math.abs(want) + 1e-12;
  expect(Math.abs(got - want) <= tol, `${what}: ${got} vs ${want}`).toBe(true);
};

describe("expressions", () => {
  it.each(fixtures.expressions)("$text", ({ text, scope, value }) => {
    close(compile(text).fn(scope as Scope), value, text);
  });

  it("refuses names outside the grammar", () => {
    expect(() => compile("max(a, b)")).toThrow(/unknown function/);
  });
});

describe("mechanisms match elektro-mechanisms", () => {
  it.each(mechanisms.map((m) => [m.name, m] as const))("%s", (_, { definition, cases }) => {
    const m = compileMechanism(definition);
    for (const c of cases) {
      fixtures.voltages.forEach((v, k) => {
        const scope = evaluateDerived(m, { ...c.inputs, v });
        for (const [n, vals] of Object.entries(c.derived)) close(scope[n], vals[k], `${n} @ ${v}`);
        for (const [n, vals] of Object.entries(c.ode)) close(m.ode[n].fn(scope), vals[k], `${n}' @ ${v}`);
        for (const [ion, vals] of Object.entries(c.currents)) {
          const out = m.currents.find((x) => (x.ion ?? "") === ion)!;
          close(out.fn(scope), vals[k], `i${ion} @ ${v}`);
        }
      });
    }
  });
});

describe("analysis", () => {
  it("finds every relaxing gate's own xinf and xtau", () => {
    for (const { name, definition, cases } of mechanisms) {
      const m = compileMechanism(definition);
      for (const v of [-80, -30, 10]) {
        const st = steadyState(m, { ...cases[0].inputs, v });
        const at = evaluateDerived(m, { ...cases[0].inputs, ...st.states, v });
        for (const s of definition.states) {
          if (!(`${s.name}inf` in at && `${s.name}tau` in at)) continue;
          expect(st.kinds[s.name], `${name}.${s.name}`).toBe("gate");
          close(st.inf[s.name]!, at[`${s.name}inf`], `${name}.${s.name}inf @ ${v}`);
          expect(Math.abs(st.tau[s.name]! - at[`${s.name}tau`]) <= 1e-9 * at[`${s.name}tau`]).toBe(true);
        }
      }
    }
  });

  it("settles a kinetic scheme from nominal values, its occupancies summing to one", () => {
    const defn = {
      name: "three",
      parameters: [],
      constants: [],
      ions: [],
      states: [
        { name: "c", dimension: "dimensionless", initial: "1" },
        { name: "o", dimension: "dimensionless", initial: "0" },
        { name: "i", dimension: "dimensionless", initial: "0" },
      ],
      time_derivatives: [],
      kinetic_schemes: [
        {
          name: "ks",
          states: ["c", "o", "i"],
          transitions: [
            { source: "c", target: "o", forward: "exp(v / 20)", reverse: "2" },
            { source: "o", target: "i", forward: "0.5", reverse: "0.25" },
          ],
        },
      ],
      derived: [],
      conditional: [],
      currents: [{ value: "o * (v - 0)" }],
      exposures: [],
    } as unknown as MechanismDefinition;
    const m = compileMechanism(defn);
    const st = steadyState(m, { ...nominalScope(defn), v: 20 });
    expect(st.kinds.o).toBe("scheme");
    // Detailed balance: o/c = e/2, i/o = 2.
    const z = 1 + Math.E / 2 + Math.E;
    close(st.states.c, 1 / z, "c∞");
    close(st.states.o, Math.E / 2 / z, "o∞");
    close(st.states.i, Math.E / z, "i∞");
    const [trace] = voltageClamp(m, nominalScope(defn), { hold: 20, steps: [20], pre: 0, step: 5, post: 0, dt: 0.01 });
    close(trace.end, (Math.E / 2 / z) * 20, "clamped at rest stays at rest");
  });

  it("clamps hh: a transient inward sodium peak, then outward potassium", () => {
    const { definition, cases } = mechanisms.find((x) => x.name === "hh")!;
    const [trace] = voltageClamp(compileMechanism(definition), cases[0].inputs, {
      hold: -90,
      steps: [0],
      pre: 2,
      step: 20,
      post: 2,
      dt: 0.01,
    });
    expect(trace.peak).toBeLessThan(-0.5);
    expect(trace.end).toBeGreaterThan(0.5);
  });
});
