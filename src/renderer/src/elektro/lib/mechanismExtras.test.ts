import { describe, expect, it } from "vitest";
import { currentClamp } from "./mechanismAnalysis";
import { diffDefinitions } from "./mechanismDiff";
import { compileMechanism, type MechanismDefinition, nominalScope } from "./mechanismEval";
import fixtures from "./mechanismEval.fixtures.json";
import { presetsOf, quantityIn, type PresetModel } from "./mechanismPresets";
import { smoothnessOf } from "./mechanismSmoothness";

const defs = Object.fromEntries(
  (fixtures.mechanisms as unknown as { name: string; definition: MechanismDefinition }[]).map((m) => [m.name, m.definition]),
);

const synthetic = (over: Partial<MechanismDefinition>): MechanismDefinition => ({
  name: "t",
  parameters: [],
  constants: [],
  ions: [],
  states: [],
  time_derivatives: [],
  kinetic_schemes: [],
  derived: [],
  conditional: [],
  currents: [],
  exposures: [],
  ...over,
});

describe("current clamp", () => {
  const m = compileMechanism(defs.hh);
  // HH's own temperature: at 37 °C its q10 makes the gates too fast to fire (heat block).
  const scope = { ...nominalScope(defs.hh), celsius: 6.3 };
  const run = (amps: number[]) =>
    currentClamp(m, scope, { vInit: -65, cm: 1, leak: { g: 0, e: -65 }, amps, pre: 5, step: 100, post: 5, dt: 0.025 });

  it("hh fires repetitively under a 10 µA/cm² step and rests without one", () => {
    const [none, ten] = run([0, 10]);
    expect(none.spikes).toBe(0);
    expect(Math.abs(none.end + 65)).toBeLessThan(2);
    // Classic HH fires ~70 Hz at 10 µA/cm².
    expect(ten.spikes).toBeGreaterThanOrEqual(5);
    expect(ten.spikes).toBeLessThanOrEqual(9);
    expect(ten.v.every(Number.isFinite)).toBe(true);
  });
});

describe("smoothness", () => {
  it("finds hNa's soft step at -30 mV, 0.5 mV wide", () => {
    const m = compileMechanism(defs.hNa);
    const s = smoothnessOf(m, nominalScope(defs.hNa));
    const step = s.softSteps.find((x) => x.where === "ntau" && x.fn === "sigmoid");
    expect(step).toBeDefined();
    expect(step!.v).toBeCloseTo(-30, 3);
    expect(step!.width).toBeCloseTo(0.5, 3);
    expect(s.singularities).toEqual([]);
  });

  it("hh writes its rates with exprel: no singularity", () => {
    const m = compileMechanism(defs.hh);
    expect(smoothnessOf(m, nominalScope(defs.hh)).singularities).toEqual([]);
  });

  it("tells a removable 0/0 from a pole", () => {
    const defn = synthetic({
      derived: [
        { name: "a", dimension: "rate", value: "0.1 * (v + 40) / (1 - exp(-(v + 40) / 10))" },
        { name: "b", dimension: "rate", value: "1 / (v + 20)" },
      ],
    });
    const s = smoothnessOf(compileMechanism(defn), nominalScope(defn));
    const a = s.singularities.find((x) => x.where === "a")!;
    const b = s.singularities.find((x) => x.where === "b")!;
    expect(a.kind).toBe("removable");
    expect(a.v).toBeCloseTo(-40, 6);
    expect(a.limit).toBeCloseTo(1, 3);
    expect(b.kind).toBe("pole");
    expect(b.v).toBeCloseTo(-20, 6);
  });

  it("does not flag a singular case where another case is chosen", () => {
    const defn = synthetic({
      conditional: [
        {
          name: "a",
          dimension: "rate",
          cases: [
            { condition: "v + 40 < 0.001", value: "1" },
            { value: "(v + 40) / (1 - exp(-(v + 40)))" },
          ],
        },
      ],
    });
    const s = smoothnessOf(compileMechanism(defn), nominalScope(defn));
    // The guard's other side starts at -39.999, where the case is not singular.
    expect(s.singularities).toEqual([]);
  });

  it("classifies a conditional's switches as jump, kink or smooth", () => {
    const defn = synthetic({
      parameters: [{ name: "p", dimension: "dimensionless", default: 1 }],
      conditional: [
        { name: "jumpy", dimension: "time", cases: [{ condition: "v < -50", value: "1" }, { value: "2" }] },
        { name: "kinked", dimension: "time", cases: [{ condition: "v < 0", value: "0" }, { value: "v" }] },
        { name: "param", dimension: "time", cases: [{ condition: "p < 2", value: "1" }, { value: "2" }] },
      ],
    });
    const s = smoothnessOf(compileMechanism(defn), nominalScope(defn));
    const jumpy = s.switches.find((x) => x.where === "jumpy")!;
    expect(jumpy.kind).toBe("jump");
    expect(jumpy.v).toBeCloseTo(-50, 6);
    expect(jumpy.jump).toBeCloseTo(1, 6);
    const kinked = s.switches.find((x) => x.where === "kinked")!;
    expect(kinked.kind).toBe("kink");
    expect(kinked.v).toBeCloseTo(0, 6);
    expect(s.offVoltage).toEqual([{ where: "param", names: ["p"] }]);
  });
});

describe("presets", () => {
  it("reads quantities in the expression units", () => {
    expect(quantityIn("0.12 S/cm2", "conductance_density")).toBe(0.12);
    expect(quantityIn("120 mS/cm²", "conductance_density")).toBeCloseTo(0.12);
    expect(quantityIn("309.15 K", "temperature")).toBeCloseTo(36);
    expect(quantityIn("-77 mV", "voltage")).toBe(-77);
    expect(quantityIn("2 µM", "concentration")).toBeCloseTo(0.002);
    expect(quantityIn("3 furlongs", "length")).toBeNull();
  });

  const model: PresetModel = {
    id: "1",
    name: "Pyramid",
    config: {
      temperature: "307.15 K",
      vInit: "-70 mV",
      cm: "1 µF/cm²",
      ions: [{ ion: "na", reversalPotential: "55 mV" }],
      mechanisms: [{ name: "HH", hash: "abc" }],
      mechanismParams: [{ mechanism: "HH", param: "el", value: "-60 mV" }],
      cells: [
        {
          id: "cell",
          biophysics: {
            compartments: [
              {
                id: "soma",
                mechanisms: ["HH"],
                ions: [{ ion: "k", reversalPotential: "-90 mV" }],
                sectionParams: [{ mechanism: "HH", param: "gnabar", distribution: { kind: "uniform", value: "0.2 S/cm2" } }],
              },
              {
                id: "dend",
                mechanisms: ["HH"],
                ions: [],
                sectionParams: [
                  { mechanism: "HH", param: "gnabar", distribution: { kind: "expression", expression: "0.1 * exp(-d / 100)" } },
                ],
              },
              { id: "axon", mechanisms: ["pas"], ions: [], sectionParams: [] },
            ],
          },
        },
      ],
    },
  };

  it("gives one preset per compartment carrying the pinned hash", () => {
    const presets = presetsOf(defs.hh, "abc", [model]);
    expect(presets.map((p) => p.label)).toEqual(["Pyramid · soma", "Pyramid · dend"]);
    const [soma, dend] = presets;
    expect(soma.values).toMatchObject({ celsius: 34, el: -60, gnabar: 0.2 });
    expect(soma.vInit).toBe(-70);
    expect(soma.cm).toBe(1);
    expect(dend.values.gnabar).toBeUndefined();
    expect(dend.notes[0]).toMatch(/varies along the section/);
  });

  it("ignores models that pin another hash", () => {
    expect(presetsOf(defs.hh, "other", [model])).toEqual([]);
  });
});

describe("diff", () => {
  it("matches entries by name and expressions by meaning", () => {
    const a = defs.hh;
    const b: MechanismDefinition = {
      ...a,
      parameters: [...a.parameters.filter((p) => p.name !== "gl"), { name: "gx", dimension: "conductance_density", default: 1 }],
      derived: a.derived.map((d) => (d.name === "q10" ? { ...d, value: "3 ** ((celsius - 6.3) / 10)" } : d.name === "beta_m" ? { ...d, value: "4 * exp(-(v + 60) / 18)" } : d)),
    };
    const diff = diffDefinitions(a, b);
    const status = (name: string) => diff.find((r) => r.name === name)?.status;
    expect(status("gl")).toBe("removed");
    expect(status("gx")).toBe("added");
    expect(status("q10")).toBe("same");
    expect(status("beta_m")).toBe("changed");
    expect(status("minf")).toBe("same");
  });
});
