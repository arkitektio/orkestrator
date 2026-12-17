import {
  type KindMeasuresFragment,
  Origin,
  type ProjectReadoutsQuery,
  ReadoutAggregate,
  type ReadoutMeasureFragment,
  type ReadoutMeasureInput,
  type ReadoutPathFragment,
  type ReadoutPathInput,
  ReadoutPick,
  type ReadoutScalarVariantInput,
  ReadoutSource,
  type ReadoutValuesQuery,
  ReadoutWithin,
} from "../../api/graphql";
import { type PathStep, stepInputs } from "../lineage/derivedPath";
import { GENERAL_FEATURE } from "./features";

/** The scalars a column reads: a key, and maybe only one origin, person or app. */
export type Variant = { key: string; origin?: Origin; creator?: string; app?: string };

/** One measure as its editor holds it: numbers as typed, empty strings for nothing. */
export type MeasureRow = {
  key: string;
  label: string;
  feature: string;
  source: ReadoutSource;
  sourceKey: string;
  /** (SCALAR) What it reads where `sourceKey` alone does not say it; empty: that key, whoever says so. */
  accepts: Variant[];
  protocol: string | null;
  unit: string;
  aggregate: ReadoutAggregate;
  min: string;
  max: string;
  /** SELF: the row's own feature; INSIDE: places inside its data, of `kind`'s feature. */
  within: ReadoutWithin;
  kind: string | null;
  /** (SCALAR, TABLE) Where its value lies, down from the member's measured data; null: about the feature itself. */
  path: PathRow | null;
};

export const blankMeasure = (): MeasureRow => ({
  key: "",
  label: "",
  feature: GENERAL_FEATURE,
  source: ReadoutSource.Scalar,
  sourceKey: "",
  accepts: [],
  protocol: null,
  unit: "",
  aggregate: ReadoutAggregate.Only,
  min: "",
  max: "",
  within: ReadoutWithin.Self,
  kind: null,
  path: null,
});

export const rowOf = (measure: ReadoutMeasureFragment): MeasureRow => ({
  key: measure.key,
  label: measure.label ?? "",
  feature: measure.feature,
  source: measure.source,
  sourceKey: measure.sourceKey ?? "",
  accepts: measure.accepts.map(({ key, origin, creator, app }) => ({
    key,
    ...(origin ? { origin } : {}),
    ...(creator ? { creator } : {}),
    ...(app ? { app } : {}),
  })),
  protocol: measure.protocol ?? null,
  unit: measure.unit ?? "",
  aggregate: measure.aggregate,
  min: measure.range?.min == null ? "" : String(measure.range.min),
  max: measure.range?.max == null ? "" : String(measure.range.max),
  within: measure.within,
  kind: measure.kind ?? null,
  path: measure.path ? pathRowOf(measure.path) : null,
});

/** The variants a row reads. The first names the column, so one whose key was typed over since reads the typed key. */
export const variantsOf = (row: Pick<MeasureRow, "source" | "sourceKey" | "accepts">): Variant[] => {
  if (row.source !== ReadoutSource.Scalar) return [];
  const key = row.sourceKey.trim();
  if (row.accepts.length > 0 && row.accepts[0].key === key) return row.accepts;
  return key ? [{ key }] : [];
};

const isPlain = (variant: Variant) => !variant.origin && !variant.creator && !variant.app;

const sameVariant = (one: Variant, other: Variant) =>
  one.key === other.key && one.origin === other.origin && one.creator === other.creator && one.app === other.app;

/** Variants as a row keeps them: each once, and none for one key whoever says so. */
const kept = (variants: Variant[]): Variant[] => {
  const once = variants.filter((variant, at) => variants.findIndex((other) => sameVariant(variant, other)) === at);
  return once.length === 1 && isPlain(once[0]) ? [] : once;
};

/** The one origin every variant asks for; null: either, or not the same for all. */
export const originAsked = (row: Pick<MeasureRow, "source" | "sourceKey" | "accepts">): Origin | null => {
  const origins = new Set(variantsOf(row).map((variant) => variant.origin ?? null));
  return origins.size === 1 ? [...origins][0] : null;
};

/** The row's variants, all of one origin (null: either). */
export const withOrigin = (row: Pick<MeasureRow, "source" | "sourceKey" | "accepts">, origin: Origin | null): Variant[] =>
  kept(variantsOf(row).map(({ origin: _, ...variant }) => (origin ? { ...variant, origin } : variant)));

type FoundValue = ReadoutValuesQuery["readoutValues"]["values"][number];

/** Whether a value found down the path is one the row reads. */
export const readsValue = (row: Pick<MeasureRow, "source" | "sourceKey" | "accepts">, value: FoundValue): boolean => {
  if (value.source !== row.source) return false;
  if (row.source === ReadoutSource.Marks) return true;
  if (row.source !== ReadoutSource.Scalar) return value.key === row.sourceKey;
  return variantsOf(row).some((variant) => variant.key === value.key && (!variant.origin || variant.origin === value.origin));
};

/** What picking a value keeps: its origin only where the key was found both computed and judged. */
export const acceptsFor = (value: FoundValue, values: readonly FoundValue[]): Variant[] =>
  value.origin && values.some((v) => v.source === value.source && v.key === value.key && v.origin !== value.origin)
    ? [{ key: value.key, origin: value.origin }]
    : [];

const numberOf = (typed: string): number | null => {
  const trimmed = typed.trim();
  if (!trimmed) return null;
  const value = Number(trimmed);
  if (Number.isNaN(value)) throw new Error(`"${typed}" is not a number`);
  return value;
};

/** `AIS length` → `ais_length`, as the backend takes keys. */
export const measureKeyOf = (typed: string): string =>
  typed
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^[_0-9]+|_+$/g, "");

export const inputOf = (row: MeasureRow): ReadoutMeasureInput => {
  const min = numberOf(row.min);
  const max = numberOf(row.max);
  const marks = row.source === ReadoutSource.Marks;
  const accepts: ReadoutScalarVariantInput[] = kept(variantsOf(row));
  const inside = row.within === ReadoutWithin.Inside;
  // A path carries the feature and protocol the value is found by.
  const path = (row.source === ReadoutSource.Scalar || row.source === ReadoutSource.Table) && !inside ? row.path : null;
  if (inside && !row.kind) throw new Error(`${row.label || row.key || "A measure"}: what kind of thing is inside? (an AIS is a Neuron's)`);
  return {
    key: measureKeyOf(row.key || row.label),
    label: row.label.trim() || undefined,
    feature: row.source === ReadoutSource.Attribute ? GENERAL_FEATURE : path?.feature || row.feature || GENERAL_FEATURE,
    // A table column reads what the rows' path ends at; its feature is the path's.
    source: row.source,
    sourceKey: marks ? undefined : row.sourceKey.trim() || undefined,
    accepts: accepts.length > 0 ? accepts : undefined,
    // Only scalars carry their own protocol; a table column follows the rows' path.
    protocol: row.source === ReadoutSource.Scalar && !inside && !path ? row.protocol || undefined : undefined,
    unit: marks ? undefined : row.unit.trim() || undefined,
    aggregate: marks ? ReadoutAggregate.Count : row.aggregate,
    range: min === null && max === null ? undefined : { min, max },
    within: row.within,
    kind: inside ? row.kind : undefined,
    path: path ? pathInputOf(path) : undefined,
  };
};

/** The rows that have something in them: a key, a label, or a source key. */
export const filledRows = (rows: MeasureRow[]): MeasureRow[] =>
  rows.filter((row) => measureKeyOf(row.key || row.label) !== "");

/** Kind defaults a readout lacks, by key: what "start from the kinds" adds. */
export const defaultsMissing = (rows: MeasureRow[], kinds: readonly Pick<KindMeasuresFragment, "measures">[]): MeasureRow[] => {
  const have = new Set(rows.map((row) => measureKeyOf(row.key || row.label)));
  const out: MeasureRow[] = [];
  for (const kind of kinds) {
    for (const measure of kind.measures) {
      if (have.has(measure.key)) continue;
      have.add(measure.key);
      out.push(rowOf(measure));
    }
  }
  return out;
};

export const AGGREGATE_LABELS: Record<ReadoutAggregate, string> = {
  [ReadoutAggregate.Only]: "the one value",
  [ReadoutAggregate.Latest]: "the newest",
  [ReadoutAggregate.Mean]: "mean",
  [ReadoutAggregate.Median]: "median",
  [ReadoutAggregate.Min]: "min",
  [ReadoutAggregate.Max]: "max",
  [ReadoutAggregate.Sum]: "sum",
  [ReadoutAggregate.Count]: "count",
};

export const SOURCE_LABELS: Record<ReadoutSource, string> = {
  [ReadoutSource.Scalar]: "Scalars",
  [ReadoutSource.Attribute]: "Attribute",
  [ReadoutSource.Marks]: "Count of marks",
  [ReadoutSource.Table]: "Table column",
};

export const PICK_LABELS: Record<ReadoutPick, string> = {
  [ReadoutPick.Only]: "read none, and say so",
  [ReadoutPick.First]: "read the oldest",
  [ReadoutPick.Latest]: "read the newest",
};

/** The rows' path as its editor holds it: the lineage page's steps, from each member's measured data. */
export type PathRow = {
  feature: string;
  protocol: string | null;
  steps: PathStep[];
  pick: ReadoutPick;
};

export const blankPath = (feature: string = GENERAL_FEATURE): PathRow => ({
  feature,
  protocol: null,
  steps: [],
  pick: ReadoutPick.Only,
});

export const pathRowOf = (path: ReadoutPathFragment): PathRow => ({
  feature: path.feature,
  protocol: path.protocol ?? null,
  steps: path.steps.map((step) => ({
    ...(step.app ? { app: step.app } : {}),
    ...(step.action ? { action: step.action } : {}),
    ...(step.kinds?.length ? { kinds: step.kinds } : {}),
    ...(step.direct ? { direct: true } : {}),
    ...(step.origin ? { origin: step.origin } : {}),
    ...(step.key ? { key: step.key } : {}),
  })),
  pick: path.pick,
});

/** Whether two paths walk the same way: a TABLE column down the rows' own path is read row by row. */
export const samePath = (one: PathRow | null, other: PathRow | null): boolean =>
  !!one &&
  !!other &&
  one.feature === other.feature &&
  (one.protocol ?? null) === (other.protocol ?? null) &&
  JSON.stringify(stepInputs(one.steps)) === JSON.stringify(stepInputs(other.steps));

export const pathInputOf = (path: PathRow): ReadoutPathInput => ({
  feature: path.feature || GENERAL_FEATURE,
  protocol: path.protocol || undefined,
  steps: stepInputs(path.steps),
  pick: path.pick,
});


/** A cell as text: `31.2 µm`, a code, or nothing. */
export const cellText = (cell: { value?: number | null; unit?: string | null; code?: string | null }): string | null => {
  if (cell.code != null) return cell.code;
  if (cell.value == null) return null;
  const value = Number.isInteger(cell.value) ? String(cell.value) : cell.value.toPrecision(4).replace(/\.?0+$/, "");
  return cell.unit ? `${value} ${cell.unit}` : value;
};

/** The slot select's value for "the project's first slot" (a project with no layout has none). */
export const FIRST_SLOT = "__first__";

/** The kinds a slot's rows are (every member's, with no layout), each once. */
export const kindsOf = (project: NonNullable<ProjectReadoutsQuery["project"]>, slot: string): KindMeasuresFragment[] => {
  const members =
    project.layout.length === 0 ? project.entities : (project.layout.find((s) => s.key === slot) ?? project.layout[0]).members;
  const byId = new Map(members.map((member) => [member.kind.id, member.kind]));
  return [...byId.values()];
};

/** The features a measure of these kinds may read, each once; `general` when they declare none. */
export const featuresOf = (kinds: readonly KindMeasuresFragment[]): { key: string; label?: string | null; general?: boolean }[] => {
  const seen = new Map<string, { key: string; label?: string | null; general?: boolean }>();
  for (const kind of kinds) for (const feature of kind.features) if (!seen.has(feature.key)) seen.set(feature.key, feature);
  if (seen.size === 0) seen.set(GENERAL_FEATURE, { key: GENERAL_FEATURE, general: true });
  return [...seen.values()];
};

/** The attribute keys these kinds declare, each once. */
export const attributesOf = (kinds: readonly KindMeasuresFragment[]): string[] => [
  ...new Set(kinds.flatMap((kind) => kind.attributes.map((a) => a.key))),
];
