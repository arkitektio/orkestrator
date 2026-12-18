import { parseQuantity } from "@/core/util/quantities";
import { BoundsTransform, type FitSpecFragment, type FitTableFragment, type FittedModelFragment } from "../api/graphql";
import { describeFree } from "./fitSpec";

/**
 * What a fit tried, step by step: a table derived from the fitted model, known by its columns
 * (written by `elektro.fitting.steps_table`). `step` and `loss`; `loss_<term>`, a part of the
 * loss; `value_<i>`, the spec's i-th free value; `prediction_<i>`, the model's answer to the
 * target table's row i. Step 0 is where the fit started, the last row is the fitted model.
 * Nothing here knows what kind of fit it was: any fitter that writes such a table is shown.
 *
 * Pure: the reading is `components/fitspec/useFitHistories`.
 */

type Row = Record<string, unknown>;

/** One free value over the steps. `fractions`: where in its bounds it was, 0 to 1. */
export type FittedValue = {
  label: string;
  unit: string;
  values: number[];
  bounds: { lower: number; upper: number; log: boolean } | null;
  fractions: number[] | null;
};

export type FitHistory = {
  steps: number[];
  loss: number[];
  /** What the loss is, as the fitter named it. */
  lossName: string;
  /** The parts the loss is made of, when the fitter kept them. */
  terms: { name: string; values: number[] }[];
  values: FittedValue[];
  /** Per step, the prediction for each target row. */
  predictions: number[][];
  /** Index of the lowest loss. */
  best: number;
};

/**
 * The table a fit was fitted to: its first two columns, what was asked and the true answer.
 * `x` is null when the first is not a number (named features): rows to list, not a curve.
 */
export type TargetCurve = { xLabel: string; yLabel: string; names: string[]; x: number[] | null; y: number[] };

const has = (table: FitTableFragment, name: string) => table.columns.some((c) => c.name === name);

export const isStepsTable = (table: FitTableFragment) => has(table, "step") && has(table, "loss");

type Resident = { __typename?: string };
const isTable = <R extends Resident>(r: R): r is R & FitTableFragment => r.__typename === "TableDataset";
const isSpec = <R extends Resident>(r: R): r is R & FitSpecFragment => r.__typename === "FitSpec";
type Kept = Extract<FittedModelFragment["derivedInto"][number], { experiments: unknown }>;
const isKept = (r: FittedModelFragment["derivedInto"][number]): r is Kept => r.__typename === "ArrayDataset";

/** What the loss of a steps table is; fits are compared only when they share it. */
export const lossName = (steps: FitTableFragment) =>
  steps.columns.find((c) => c.name === "loss")?.longName ?? "Loss";

/**
 * The experiment a fitter drew its runs in: the one drawing most of what it kept, the oldest
 * of those (one made later, over a single trace, is somebody's own look at it).
 */
export const comparisonOf = (kept: readonly Pick<Kept, "experiments">[]) => {
  const drawn = new Map<string, { id: string; name: string; count: number }>();
  for (const { experiments } of kept)
    for (const { id, name } of experiments) {
      const seen = drawn.get(id);
      if (seen) seen.count += 1;
      else drawn.set(id, { id, name, count: 1 });
    }
  return [...drawn.values()].reduce<{ id: string; name: string; count: number } | null>(
    (best, e) => (!best || e.count > best.count || (e.count === best.count && Number(e.id) < Number(best.id)) ? e : best),
    null,
  );
};

/** A model's fit: its spec, what it was fitted to, and what it kept; null when no fit made it. */
export const fitOf = (model: FittedModelFragment) => {
  const fit = model.derivedFrom.find((edge) => edge.fit)?.fit;
  if (!fit) return null;
  const sources = model.derivedFrom.flatMap((edge) => edge.output?.residents ?? []);
  return {
    fit,
    spec: sources.find(isSpec) ?? null,
    /** Every dataset the loss compared the model to, of any kind. */
    targets: sources.filter((r): r is Extract<typeof r, { name: string }> => "name" in r && !isSpec(r)),
    /** The one its predictions answer row by row. */
    target: sources.find(isTable) ?? null,
    steps: model.derivedInto.filter(isTable).find(isStepsTable),
    comparison: comparisonOf(model.derivedInto.filter(isKept)),
  };
};

/**
 * Fits whose losses mean the same thing side by side: one loss, against the same datasets.
 * Newest first, as the server lists them; a fit that kept no steps has no loss curve.
 */
export const comparableFits = (models: readonly FittedModelFragment[]) => {
  const groups = new Map<string, { key: string; loss: string; targets: string[]; models: FittedModelFragment[] }>();
  for (const model of models) {
    const fit = fitOf(model);
    if (!fit?.steps) continue;
    const loss = lossName(fit.steps);
    const key = JSON.stringify([loss, ...fit.targets.map((t) => `${t.__typename}:${t.id}`).sort()]);
    const group = groups.get(key) ?? { key, loss, targets: fit.targets.map((t) => t.name), models: [] };
    group.models.push(model);
    groups.set(key, group);
  }
  return [...groups.values()];
};

const PREFIXES: Record<string, number> = { p: 1e-12, n: 1e-9, u: 1e-6, m: 1e-3, c: 1e-2, k: 1e3 };

/** The ways to read a unit as a prefix and the rest: "mS/cm2" is itself, or 1e-3 of "S/cm2". */
const readings = (unit: string): [number, string][] => {
  const plain = unit.replace(/[µμ]/g, "u").replace(/\*\*|\^|\s/g, "").replace(/²/g, "2");
  const factor = PREFIXES[plain[0]];
  return factor && plain.length > 1 ? [[1, plain], [factor, plain.slice(1)]] : [[1, plain]];
};

/** What turns a number in `from` into one in `to`, when they differ by a prefix at most. */
export const unitFactor = (from: string, to: string): number | null => {
  for (const [a, restA] of readings(from)) for (const [b, restB] of readings(to)) if (restA === restB) return a / b;
  return null;
};

const inUnit = (quantity: string, unit: string): number | null => {
  const { magnitude, unit: from } = parseQuantity(quantity);
  const factor = unitFactor(from, unit);
  return magnitude === null || factor === null ? null : magnitude * factor;
};

/** Where `value` lies between its bounds, 0 to 1, on the scale the fit moved it on. */
export const fractionIn = (value: number, { lower, upper, log }: NonNullable<FittedValue["bounds"]>) => {
  const at = log ? Math.log(value / lower) / Math.log(upper / lower) : (value - lower) / (upper - lower);
  return Math.min(1, Math.max(0, at));
};

const numbers = (rows: readonly Row[], name: string) => rows.map((row) => Number(row[name] ?? NaN));

/** The columns `<prefix>_0`, `<prefix>_1`, … in that order. */
const indexed = (table: FitTableFragment, prefix: string) => {
  const out: FitTableFragment["columns"][number][] = [];
  for (;;) {
    const column = table.columns.find((c) => c.name === `${prefix}_${out.length}`);
    if (!column) return out;
    out.push(column);
  }
};

export const readHistory = (
  table: FitTableFragment,
  rows: readonly Row[],
  spec: Pick<FitSpecFragment, "free"> | null,
): FitHistory | null => {
  if (rows.length === 0) return null;
  const loss = numbers(rows, "loss");
  const values = indexed(table, "value").map((column, i): FittedValue => {
    const free = spec?.free[i];
    const unit = column.unit ?? "";
    const lower = free ? inUnit(free.bounds.lower, unit) : null;
    const upper = free ? inUnit(free.bounds.upper, unit) : null;
    const bounds =
      free && lower !== null && upper !== null && lower < upper
        ? { lower, upper, log: free.bounds.transform === BoundsTransform.Log }
        : null;
    const tried = numbers(rows, column.name);
    return {
      label: free ? describeFree(free) : (column.longName ?? column.name),
      unit,
      values: tried,
      bounds,
      fractions: bounds && tried.map((v) => fractionIn(v, bounds)),
    };
  });
  const predictions = indexed(table, "prediction").map((c) => numbers(rows, c.name));
  return {
    steps: numbers(rows, "step"),
    loss,
    lossName: lossName(table),
    terms: table.columns
      .filter((c) => c.name.startsWith("loss_"))
      .map((c) => ({ name: c.longName ?? c.name.slice("loss_".length), values: numbers(rows, c.name) })),
    values,
    predictions: rows.map((_, k) => predictions.map((column) => column[k])),
    best: loss.reduce((best, l, k) => (l < loss[best] || Number.isNaN(loss[best]) ? k : best), 0),
  };
};

const columnLabel = ({ longName, name, unit }: FitTableFragment["columns"][number]) =>
  `${longName ?? name}${unit ? ` (${unit})` : ""}`;

export const readTarget = (table: FitTableFragment, rows: readonly Row[]): TargetCurve | null => {
  const [x, y] = [...table.columns].sort((a, b) => a.order - b.order);
  if (!x || !y || rows.length === 0) return null;
  const asked = numbers(rows, x.name);
  return {
    xLabel: columnLabel(x),
    yLabel: columnLabel(y),
    names: rows.map((row) => String(row[x.name] ?? "")),
    x: asked.every(Number.isFinite) ? asked : null,
    y: numbers(rows, y.name),
  };
};
