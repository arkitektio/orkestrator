/**
 * The values a neuron model gives a mechanism, as a scope for the behaviour panel: its global
 * mechanism params, one compartment's section params, the ions there and the bath temperature.
 */
import { parseQuantity, toBase } from "@/core/util/quantities";
import { type Dimension, inputsOf, type MechanismDefinition, type Scope } from "./mechanismEval";

/** A unit written the way models write it ("S/cm2", "uA/cm2", "degC") to one key. */
const normalizeUnit = (unit: string) =>
  unit
    .trim()
    .replace(/²/g, "2")
    .replace(/[µμ]/g, "u")
    .replace(/\s*[·*]\s*/g, "*")
    .replace(/\s+/g, "")
    .replace(/^1\//, "/");

/** Each dimension's accepted units, as factors to the unit the expressions are written in (`UNITS`). */
const FACTORS: Record<Dimension, Record<string, number>> = {
  dimensionless: { "": 1, "1": 1, dimensionless: 1 },
  voltage: { mV: 1, V: 1e3, uV: 1e-3 },
  time: { ms: 1, s: 1e3, us: 1e-3, min: 6e4 },
  rate: { "/ms": 1, "/s": 1e-3, Hz: 1e-3, kHz: 1, "ms**-1": 1, "s**-1": 1e-3 },
  conductance_density: { "S/cm2": 1, "mS/cm2": 1e-3, "uS/cm2": 1e-6, "S/m2": 1e-4, "mho/cm2": 1, "pS/um2": 1e-4 },
  current_density: { "mA/cm2": 1, "uA/cm2": 1e-3, "nA/cm2": 1e-6, "A/m2": 0.1, "nA/um2": 100, "pA/um2": 0.1 },
  concentration: { mM: 1, uM: 1e-3, nM: 1e-6, M: 1e3, "mol/L": 1e3, "mmol/L": 1 },
  concentration_rate: { "mM/ms": 1, "mM/s": 1e-3, "uM/ms": 1e-3 },
  temperature: { degC: 1, "°C": 1, C: 1 },
  length: { um: 1, nm: 1e-3, mm: 1e3, cm: 1e4, m: 1e6 },
  charge_per_mole: { "C/mol": 1, "coulomb/mol": 1 },
  energy_per_mole_kelvin: { "J/(mol*K)": 1, "J/mol/K": 1, "J/K/mol": 1 },
};

/** A quantity string as a number in the dimension's fixed unit, or null where it cannot be read. */
export const quantityIn = (value: string | null | undefined, dimension: Dimension): number | null => {
  const { magnitude, unit } = parseQuantity(value ?? null);
  if (magnitude === null) return null;
  const u = normalizeUnit(unit);
  if (dimension === "temperature" && (u === "K" || u === "kelvin")) return magnitude - 273.15;
  const table = FACTORS[dimension];
  const factor = table[u] ?? Object.entries(table).find(([k]) => normalizeUnit(k) === u)?.[1];
  return factor === undefined ? null : magnitude * factor;
};

/** What the preset query brings: a model's config, only the parts a preset reads. */
export type PresetModel = {
  id: string;
  name: string;
  config: {
    temperature: string;
    vInit: string;
    cm?: string | null;
    ions: PresetIon[];
    mechanisms: { name: string; hash: string }[];
    mechanismParams: { mechanism: string; param: string; value: string }[];
    cells: { id: string; biophysics: { compartments: PresetCompartment[] } }[];
  };
};

type PresetIon = {
  ion: string;
  reversalPotential?: string | null;
  internalConcentration?: string | null;
  externalConcentration?: string | null;
};

type PresetCompartment = {
  id: string;
  mechanisms: string[];
  ions: PresetIon[];
  sectionParams: {
    mechanism: string;
    param: string;
    distribution: { kind: string; value?: string | null; proximalValue?: string | null; expression?: string | null };
  }[];
};

export type Preset = {
  key: string;
  label: string;
  modelId: string;
  /** Values for the panel's controls, keyed by name. */
  values: Scope;
  /** The membrane start and capacitance the model runs with, for current clamp. */
  vInit: number | null;
  cm: number | null;
  /** What the panel could not take as set, or took only in part, as sentences. */
  notes: string[];
};

/**
 * One preset per compartment (per cell) that carries the mechanism; a model that pins it on no
 * compartment still gives its globals, temperature and ions.
 */
export const presetsOf = (defn: MechanismDefinition, hash: string, models: PresetModel[]): Preset[] => {
  const out: Preset[] = [];
  const params = new Map(defn.parameters.map((p) => [p.name, p]));
  const inputs = inputsOf(defn);

  for (const model of models) {
    const pin = model.config.mechanisms.find((x) => x.hash === hash);
    if (!pin) continue;
    const name = pin.name;

    const base = (): { values: Scope; notes: string[] } => {
      const values: Scope = {};
      const notes: string[] = [];
      const celsius = quantityIn(model.config.temperature, "temperature");
      if (celsius !== null) values.celsius = celsius;
      for (const mp of model.config.mechanismParams) {
        if (mp.mechanism !== name) continue;
        const p = params.get(mp.param);
        if (!p) {
          notes.push(`${mp.param} is not a parameter of this definition`);
          continue;
        }
        const x = quantityIn(mp.value, p.dimension);
        if (x === null) notes.push(`${mp.param} = ${mp.value}: unit not understood`);
        else values[mp.param] = x;
      }
      return { values, notes };
    };

    const ionsInto = (values: Scope, ions: PresetIon[]) => {
      for (const input of inputs) {
        if (!input.species) continue;
        const ion = ions.find((i) => i.ion === input.species);
        if (!ion) continue;
        const raw =
          input.what === "erev"
            ? ion.reversalPotential
            : input.what === "ci"
              ? ion.internalConcentration
              : input.what === "co"
                ? ion.externalConcentration
                : null;
        const x = quantityIn(raw, input.dimension);
        if (x !== null) values[input.name] = x;
      }
    };

    const vInit = quantityIn(model.config.vInit, "voltage");
    const cm = model.config.cm ? toBase(model.config.cm, "capacitance", NaN) : NaN;

    const compartments = model.config.cells.flatMap((cell) =>
      cell.biophysics.compartments.filter((c) => c.mechanisms.includes(name)).map((c) => ({ cell: cell.id, c })),
    );
    const multiCell = new Set(compartments.map((x) => x.cell)).size > 1;

    if (compartments.length === 0) {
      const { values, notes } = base();
      ionsInto(values, model.config.ions);
      out.push({ key: model.id, label: model.name, modelId: model.id, values, vInit, cm: Number.isFinite(cm) ? cm : null, notes });
      continue;
    }

    for (const { cell, c } of compartments) {
      const { values, notes } = base();
      // A compartment's own ions override the model's, by ion name.
      ionsInto(values, [...model.config.ions.filter((i) => !c.ions.some((x) => x.ion === i.ion)), ...c.ions]);
      for (const sp of c.sectionParams) {
        if (sp.mechanism !== name) continue;
        const p = params.get(sp.param);
        if (!p) {
          notes.push(`${sp.param} is not a parameter of this definition`);
          continue;
        }
        const d = sp.distribution;
        const raw = d.kind === "uniform" ? d.value : d.kind === "linear" ? d.proximalValue : null;
        if (raw === null || raw === undefined) {
          notes.push(`${sp.param} varies along the section (${d.expression ?? d.kind})`);
          continue;
        }
        const x = quantityIn(raw, p.dimension);
        if (x === null) notes.push(`${sp.param} = ${raw}: unit not understood`);
        else {
          values[sp.param] = x;
          if (d.kind === "linear") notes.push(`${sp.param} is graded along the section: its proximal value is used`);
        }
      }
      out.push({
        key: `${model.id}:${cell}:${c.id}`,
        label: `${model.name} · ${multiCell ? `${cell} / ` : ""}${c.id}`,
        modelId: model.id,
        values,
        vInit,
        cm: Number.isFinite(cm) ? cm : null,
        notes,
      });
    }
  }
  return out;
};
