/**
 * A model's biophysics as it is read: per compartment, the mechanisms it carries, each with the
 * values set for it (model-wide and on the compartment), in units a person reads. Pure, so the
 * section card and the Info rail say the same thing and a test can pin it.
 */
import { formatMagnitude, formatQuantityText } from "@/core/util/units";
import {
  BoundsTransform,
  type CompartmentFragment,
  DistributionKind,
  type ListMechanismFragment,
  type MechanismParamFragment,
  type SectionParamMapFragment,
} from "../../api/graphql";

/** One parameter value, as shown. */
export type ParamRow = {
  param: string;
  /** The value: `0.0025 S/cm²`, `0.1 → 0.02 S/cm²` along the section, or the expression. */
  value: string;
  /** Where it was set: on the compartment, model-wide, or along the section. */
  scope: "compartment" | "model";
  kind: "uniform" | "linear" | "expression";
  /** The definition's default, in its unit (`0.12 S/cm²`), when known. */
  defaultValue?: string;
  description?: string | null;
  /** A fit's range, when a fit may change it. */
  fit?: { lower: string; upper: string; log: boolean; position: number | null };
};

export type MechanismGroup = {
  name: string;
  /** The pinned definition, for a link; missing when the pin names no stored mechanism. */
  mechanism?: ListMechanismFragment;
  params: ParamRow[];
};

const number = (value: string | null | undefined): number | null => {
  if (!value) return null;
  const x = parseFloat(value);
  return Number.isFinite(x) ? x : null;
};

/** Where `value` sits in [lower, upper], 0…1 (log-spaced for a log range), or null. */
export const fitPosition = (value: number | null, lower: number | null, upper: number | null, log: boolean): number | null => {
  if (value === null || lower === null || upper === null || upper === lower) return null;
  if (log) {
    if (value <= 0 || lower <= 0 || upper <= 0) return null;
    return clamp((Math.log(value) - Math.log(lower)) / (Math.log(upper) - Math.log(lower)));
  }
  return clamp((value - lower) / (upper - lower));
};
const clamp = (x: number) => Math.min(1, Math.max(0, x));

/** The unit part of a quantity string, shown. */
const unitOf = (value: string | null | undefined) => {
  const text = formatQuantityText(value ?? "");
  const space = text.indexOf(" ");
  return space > 0 ? text.slice(space + 1) : "";
};

/** A fit's range alone, for a value whose current reading is not at hand. */
export const boundsFit = (bounds: {
  lower: string;
  upper: string;
  transform: BoundsTransform;
}): NonNullable<ParamRow["fit"]> => ({
  lower: formatQuantityText(bounds.lower),
  upper: formatQuantityText(bounds.upper),
  log: bounds.transform === BoundsTransform.Log,
  position: null,
});

export const sectionParamRow = (p: SectionParamMapFragment, mechanism?: ListMechanismFragment): ParamRow => {
  const declared = mechanism?.parameters.find((x) => x.name === p.param);
  const d = p.distribution;
  let value: string;
  let kind: ParamRow["kind"] = "uniform";
  if (d.kind === DistributionKind.Linear) {
    kind = "linear";
    const unit = unitOf(d.proximalValue);
    const from = formatQuantityText(d.proximalValue).replace(` ${unit}`, "");
    value = `${from} → ${formatQuantityText(d.distalValue)}`;
  } else if (d.kind === DistributionKind.Expression) {
    kind = "expression";
    value = d.expression ?? "—";
  } else {
    value = formatQuantityText(d.value);
  }
  const fit =
    p.trainable && p.bounds
      ? {
          lower: formatQuantityText(p.bounds.lower),
          upper: formatQuantityText(p.bounds.upper),
          log: p.bounds.transform === BoundsTransform.Log,
          position: fitPosition(
            kind === "uniform" ? number(d.value) : null,
            number(p.bounds.lower),
            number(p.bounds.upper),
            p.bounds.transform === BoundsTransform.Log,
          ),
        }
      : undefined;
  return {
    param: p.param,
    value,
    scope: "compartment",
    kind,
    defaultValue: declared ? formatQuantityText(`${declared.default} ${declared.unit}`) : undefined,
    description: p.description ?? declared?.description,
    fit,
  };
};

const modelParamRow = (p: MechanismParamFragment, mechanism?: ListMechanismFragment): ParamRow => {
  const declared = mechanism?.parameters.find((x) => x.name === p.param);
  return {
    param: p.param,
    value: formatQuantityText(p.value),
    scope: "model",
    kind: "uniform",
    defaultValue: declared ? formatQuantityText(`${declared.default} ${declared.unit}`) : undefined,
    description: p.description ?? declared?.description,
  };
};

/**
 * A compartment's mechanisms, each with its values: the model-wide params first, then the
 * compartment's own (which override a model-wide one of the same name). Mechanisms with values
 * come first, in the compartment's order; the rest keep theirs.
 */
export const mechanismGroups = (
  compartment: CompartmentFragment,
  config: { mechanisms: { name: string; hash: string }[]; mechanismParams: MechanismParamFragment[] },
  mechanisms: readonly ListMechanismFragment[],
): MechanismGroup[] => {
  const groups = compartment.mechanisms.map((name): MechanismGroup => {
    const pin = config.mechanisms.find((m) => m.name === name);
    const mechanism = pin ? mechanisms.find((m) => m.hash === pin.hash) : undefined;
    const own = compartment.sectionParams.filter((p) => p.mechanism === name).map((p) => sectionParamRow(p, mechanism));
    const global = config.mechanismParams
      .filter((p) => p.mechanism === name && !own.some((o) => o.param === p.param))
      .map((p) => modelParamRow(p, mechanism));
    return { name, mechanism, params: [...global, ...own] };
  });
  return [...groups.filter((g) => g.params.length), ...groups.filter((g) => !g.params.length)];
};

/** A temperature in kelvin also in °C, the way NEURON's `celsius` reads it. */
export const temperatureText = (value: string | null | undefined): string => {
  const shown = formatQuantityText(value);
  const x = number(value ?? null);
  if (x === null || !/\bK\b|kelvin/.test(value ?? "")) return shown;
  return `${shown} · ${formatMagnitude(+(x - 273.15).toFixed(2))} °C`;
};
