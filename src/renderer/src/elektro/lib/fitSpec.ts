import type { QuantityInputProps } from "@arkitektio/bsx/ports/forms/QuantityInput";
import {
  BoundsTransform,
  MorphologyModelFragment,
  DistributionKind,
  FitTargetKind,
  FreeValueFragment,
  FreeValueInput,
  IonField,
  IonStyle,
  LinearEnd,
  ModelField,
  SectionField,
} from "../api/graphql";

/** A range a fit keeps a value in, as typed. */
export type EditableBounds = { lower: string; upper: string; transform: BoundsTransform };

/** The unit hints a `QuantityInput` takes. */
export type QuantityHint = Pick<QuantityInputProps, "dimension" | "units" | "defaultUnit">;

/** One value of a model a fit spec may free: where it lives, its value, and how its bounds are typed. */
export type FreeTarget = {
  key: string;
  group: string;
  /** Where in the cell it acts: everywhere, on every section of a compartment, or on one section. */
  scope: { cell?: string; compartment?: string; section?: string };
  label: string;
  value: string;
  quantity: QuantityHint;
  transform: BoundsTransform;
  /** False for temperature: the server refuses LOG bounds on it. */
  logAllowed: boolean;
  target: Omit<FreeValueInput, "bounds">;
};

/** A free value's identity: two entries with one key free the same value. */
export const freeKey = (t: Omit<FreeValueInput, "bounds"> | FreeValueFragment) =>
  [
    t.kind,
    t.cell,
    t.compartment,
    t.mechanism,
    t.param,
    t.end,
    t.section,
    t.sectionField,
    t.modelField,
    t.ion,
    t.ionField,
  ].join("|");

const ION_FIELDS = [
  [IonField.ReversalPotential, "reversalPotential", "reversal potential", "voltage"],
  [IonField.InternalConcentration, "internalConcentration", "internal concentration", "concentration"],
  [IonField.ExternalConcentration, "externalConcentration", "external concentration", "concentration"],
] as const;

type Ion = MorphologyModelFragment["config"]["ions"][number];

/** The ion values a fit may free, as the ion's style allows them. */
const ionValues = (ion: Ion) =>
  ION_FIELDS.filter(
    ([field]) =>
      (field !== IonField.ReversalPotential || ion.style === IonStyle.FixedReversal) &&
      (field !== IonField.InternalConcentration || ion.style !== IonStyle.Accumulated),
  ).map(([field, attr, label, dimension]) => ({ field, value: ion[attr], label, dimension }));

/**
 * Every value of `model` a fit spec may free, as the server checks them: set values only, a
 * linear parameter by its ends, no expression, no length or diameter of a traced section, a
 * section's ra and cm only where it sets its own.
 */
export const freeTargets = (model: MorphologyModelFragment): FreeTarget[] => {
  const { config } = model;
  const out: FreeTarget[] = [];
  const units = new Map<string, Map<string, string>>();
  for (const pin of config.mechanisms) {
    const mechanism = model.mechanisms.find((m) => m.hash === pin.hash);
    if (mechanism) units.set(pin.name, new Map(mechanism.parameters.map((p) => [p.name, p.unit])));
  }
  const paramUnit = (mechanism: string, param: string): QuantityHint => {
    const unit = units.get(mechanism)?.get(param);
    return unit ? { units: [unit], defaultUnit: unit } : {};
  };
  const add = (
    group: string,
    label: string,
    value: string | null | undefined,
    quantity: QuantityHint,
    target: Omit<FreeValueInput, "bounds">,
    transform = BoundsTransform.Log,
  ) => {
    if (value == null || value === "") return;
    const logAllowed = target.modelField !== ModelField.Temperature;
    const scope = { cell: target.cell ?? undefined, compartment: target.compartment ?? undefined, section: target.section ?? undefined };
    out.push({ key: freeKey(target), group, scope, label, value, quantity, transform, logAllowed, target });
  };

  const linear = BoundsTransform.Linear;
  add("Model", "temperature", config.temperature, { dimension: "temperature" }, { kind: FitTargetKind.Model, modelField: ModelField.Temperature }, linear);
  add("Model", "v init", config.vInit, { dimension: "voltage" }, { kind: FitTargetKind.Model, modelField: ModelField.VInit }, linear);
  add("Model", "ra", config.ra, { dimension: "resistivity" }, { kind: FitTargetKind.Model, modelField: ModelField.Ra });
  add("Model", "cm", config.cm, { dimension: "capacitance" }, { kind: FitTargetKind.Model, modelField: ModelField.Cm });
  for (const ion of config.ions) {
    for (const { field, value, label, dimension } of ionValues(ion)) {
      add("Ions", `${ion.ion} ${label}`, value, { dimension }, { kind: FitTargetKind.Ion, ion: ion.ion, ionField: field }, dimension === "voltage" ? linear : BoundsTransform.Log);
    }
  }
  for (const p of config.mechanismParams) {
    add("Mechanism parameters", `${p.mechanism}.${p.param}`, p.value, paramUnit(p.mechanism, p.param), { kind: FitTargetKind.MechanismParam, mechanism: p.mechanism, param: p.param });
  }

  for (const cell of config.cells) {
    for (const compartment of cell.biophysics.compartments) {
      const group = `Compartment ${compartment.id}`;
      for (const p of compartment.sectionParams) {
        const name = `${p.mechanism}.${p.param}`;
        const at = { kind: FitTargetKind.SectionParam, cell: cell.id, compartment: compartment.id, mechanism: p.mechanism, param: p.param };
        const d = p.distribution;
        if (d.kind === DistributionKind.Uniform) add(group, name, d.value, paramUnit(p.mechanism, p.param), at);
        if (d.kind === DistributionKind.Linear) {
          add(group, `${name} (proximal)`, d.proximalValue, paramUnit(p.mechanism, p.param), { ...at, end: LinearEnd.Proximal });
          add(group, `${name} (distal)`, d.distalValue, paramUnit(p.mechanism, p.param), { ...at, end: LinearEnd.Distal });
        }
      }
      for (const ion of compartment.ions) {
        for (const { field, value, label, dimension } of ionValues(ion)) {
          add(group, `${ion.ion} ${label}`, value, { dimension }, { kind: FitTargetKind.Ion, cell: cell.id, compartment: compartment.id, ion: ion.ion, ionField: field }, dimension === "voltage" ? linear : BoundsTransform.Log);
        }
      }
    }
    for (const section of cell.topology.sections) {
      const group = `Section ${section.id}`;
      const at = { kind: FitTargetKind.Section, cell: cell.id, section: section.id };
      if (!section.coords?.length) {
        add(group, "length", section.length, { dimension: "length" }, { ...at, sectionField: SectionField.Length });
        add(group, "diameter", section.diam, { dimension: "length" }, { ...at, sectionField: SectionField.Diam });
      }
      add(group, "ra", section.ra, { dimension: "resistivity" }, { ...at, sectionField: SectionField.Ra });
      add(group, "cm", section.cm, { dimension: "capacitance" }, { ...at, sectionField: SectionField.Cm });
    }
  }
  return out;
};

/** A quantity's number and unit ("0.1 S/cm2" → [0.1, "S/cm2"]). */
const splitQuantity = (q: string): [number, string] => {
  const match = /^\s*([-+0-9.eE]+)\s*(.*)$/.exec(q);
  return match ? [parseFloat(match[1]), match[2].trim()] : [NaN, ""];
};

/**
 * The bounds' own problem, if any: an empty or inverted range, a log range through zero, or a
 * range that leaves out `start` (the model's value, where a fit begins).
 */
export const boundsProblem = (bounds: EditableBounds, start?: string | null): string | null => {
  const [lower, lowerUnit] = splitQuantity(bounds.lower);
  const [upper, upperUnit] = splitQuantity(bounds.upper);
  if (Number.isNaN(lower) || Number.isNaN(upper)) return "bounds need a lower and an upper value";
  if (bounds.transform === BoundsTransform.Log && (lower <= 0 || upper <= 0)) return "log bounds must be positive";
  // Compared only in one unit: a mixed pair is the server's to judge.
  if (lowerUnit !== upperUnit) return null;
  if (lower >= upper) return "lower must be below upper";
  if (start) {
    const [value, unit] = splitQuantity(start);
    if (!Number.isNaN(value) && unit === lowerUnit && (value < lower || value > upper))
      return "the model's value lies outside the bounds";
  }
  return null;
};

/** A range around a value: a share either side, or a factor down and up. */
export type BoundsSpread = { id: string; label: string; around: (magnitude: number) => [number, number] };

export const SPREADS: BoundsSpread[] = [
  { id: "10%", label: "±10%", around: (n) => [n * 0.9, n * 1.1] },
  { id: "20%", label: "±20%", around: (n) => [n * 0.8, n * 1.2] },
  { id: "50%", label: "±50%", around: (n) => [n * 0.5, n * 1.5] },
  { id: "x2", label: "×2", around: (n) => [n / 2, n * 2] },
  { id: "x10", label: "×10", around: (n) => [n / 10, n * 10] },
];

/** The spread a new free value starts with. */
export const DEFAULT_SPREAD = SPREADS[1];

/** Six significant digits: 0.014 × 0.8 reads 0.0112, not 0.011200000000000002. */
const tidy = (x: number) => String(Number(x.toPrecision(6)));

/** `spread` around `start`, in its unit; null when there is nothing to spread around (no value, or zero). */
export const spreadBounds = (start: string, spread: BoundsSpread): Pick<EditableBounds, "lower" | "upper"> | null => {
  const [value, unit] = splitQuantity(start);
  if (!Number.isFinite(value) || value === 0) return null;
  const [a, b] = spread.around(Math.abs(value));
  // A negative value spreads the same way, mirrored: -63 mV ±20% is -75.6 … -50.4 mV.
  const [lower, upper] = value > 0 ? [a, b] : [-b, -a];
  const quantity = (x: number) => (unit ? `${tidy(x)} ${unit}` : tidy(x));
  return { lower: quantity(lower), upper: quantity(upper) };
};

/** The spread `bounds` were made with, if they still match one. */
export const matchingSpread = (bounds: EditableBounds, start: string): BoundsSpread | null =>
  SPREADS.find((s) => {
    const made = spreadBounds(start, s);
    return made && made.lower === bounds.lower && made.upper === bounds.upper;
  }) ?? null;

/** Whether log bounds can hold `start`: only a positive value has a log range around it. */
export const logFits = (start: string) => splitQuantity(start)[0] > 0;

/**
 * The bounds a value gets when it is freed: ±20% around the model's value, on the target's
 * scale (log unless the value is not positive, or the target has no log scale).
 */
export const defaultBounds = (start: string, transform: BoundsTransform, logAllowed: boolean): EditableBounds => ({
  ...(spreadBounds(start, DEFAULT_SPREAD) ?? { lower: "", upper: "" }),
  transform: transform === BoundsTransform.Log && logAllowed && logFits(start) ? BoundsTransform.Log : BoundsTransform.Linear,
});

/** A chosen value and its bounds, as `createFitSpec` takes it. */
export const toFreeValueInput = (target: FreeTarget, bounds: EditableBounds): FreeValueInput => ({
  ...target.target,
  bounds: { lower: bounds.lower, upper: bounds.upper, transform: bounds.transform },
});

const lower = (s: string) => s.toLowerCase().replaceAll("_", " ");

/** A stored free value in one line: where it lives and what it is. */
export const describeFree = (f: FreeValueFragment): string => {
  switch (f.kind) {
    case FitTargetKind.SectionParam:
      return `${f.compartment} · ${f.mechanism}.${f.param}${f.end ? ` (${lower(f.end)})` : ""}`;
    case FitTargetKind.MechanismParam:
      return `${f.mechanism}.${f.param}`;
    case FitTargetKind.Section:
      return `section ${f.section} · ${lower(f.sectionField ?? "")}`;
    case FitTargetKind.Model:
      return `model · ${lower(f.modelField ?? "")}`;
    case FitTargetKind.Ion:
      return `${f.compartment ? `${f.compartment} · ` : ""}${f.ion} ${lower(f.ionField ?? "")}`;
  }
};

/** The targets acting on one section: its compartment's values and its own. */
export const sectionTargets = (targets: FreeTarget[], cell: string, compartment: string | null, section: string) =>
  targets.filter(
    ({ scope }) =>
      scope.cell === cell && (scope.section === section || (!scope.section && !!compartment && scope.compartment === compartment)),
  );

/**
 * The sections a draft's chosen values act on, for the view to pick out; null when there is
 * nothing to pick out (nothing chosen, or only values that act on the whole model).
 */
export const draftSections = (
  targets: FreeTarget[],
  chosen: Record<string, unknown>,
  sections: readonly { id: string; cellId: string; category: string | null }[],
): Set<string> | null => {
  const scoped = targets.filter((t) => chosen[t.key] && t.scope.cell);
  if (scoped.length === 0) return null;
  return new Set(
    sections
      .filter((s) =>
        scoped.some(
          ({ scope }) =>
            scope.cell === s.cellId && (scope.section ? scope.section === s.id : scope.compartment === s.category),
        ),
      )
      .map((s) => s.id),
  );
};
