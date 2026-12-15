import {
  type KindMeasuresFragment,
  type ProjectReadoutsQuery,
  ReadoutAggregate,
  type ReadoutMeasureFragment,
  type ReadoutMeasureInput,
  ReadoutPick,
  ReadoutSource,
  ReadoutWithin,
} from "../../api/graphql";
import { GENERAL_FEATURE } from "./features";

/** One measure as its editor holds it: numbers as typed, empty strings for nothing. */
export type MeasureRow = {
  key: string;
  label: string;
  feature: string;
  source: ReadoutSource;
  sourceKey: string;
  protocol: string | null;
  unit: string;
  aggregate: ReadoutAggregate;
  min: string;
  max: string;
  /** SELF: the row's own feature; INSIDE: places inside its data, of `kind`'s feature. */
  within: ReadoutWithin;
  kind: string | null;
  /** (TABLE) The find rule: every condition given must hold. `sourceKey` is the column. */
  madeWithApp: string;
  madeWithVersion: string;
  tableName: string;
  classifiesKind: string | null;
  classifiesFeature: string;
  /** The row's n-th measurement, as typed. */
  measurement: string;
  pick: ReadoutPick;
  /** One row filter: `column = equals`. */
  filterColumn: string;
  filterEquals: string;
};

const NO_TABLE_RULE = {
  madeWithApp: "",
  madeWithVersion: "",
  tableName: "",
  classifiesKind: null,
  classifiesFeature: "",
  measurement: "",
  pick: ReadoutPick.Only,
  filterColumn: "",
  filterEquals: "",
};

export const blankMeasure = (): MeasureRow => ({
  key: "",
  label: "",
  feature: GENERAL_FEATURE,
  source: ReadoutSource.Scalar,
  sourceKey: "",
  protocol: null,
  unit: "",
  aggregate: ReadoutAggregate.Only,
  min: "",
  max: "",
  within: ReadoutWithin.Self,
  kind: null,
  ...NO_TABLE_RULE,
});

export const rowOf = (measure: ReadoutMeasureFragment): MeasureRow => ({
  key: measure.key,
  label: measure.label ?? "",
  feature: measure.feature,
  source: measure.source,
  sourceKey: measure.sourceKey ?? "",
  protocol: measure.protocol ?? null,
  unit: measure.unit ?? "",
  aggregate: measure.aggregate,
  min: measure.range?.min == null ? "" : String(measure.range.min),
  max: measure.range?.max == null ? "" : String(measure.range.max),
  within: measure.within,
  kind: measure.kind ?? null,
  madeWithApp: measure.find?.madeWith?.app ?? "",
  madeWithVersion: measure.find?.madeWith?.version ?? "",
  tableName: measure.find?.name ?? "",
  classifiesKind: measure.find?.classifies?.kind ?? null,
  classifiesFeature: measure.find?.classifies?.feature ?? "",
  measurement: measure.find?.measurement == null ? "" : String(measure.find.measurement),
  pick: measure.pick ?? ReadoutPick.Only,
  filterColumn: measure.rows[0]?.column ?? "",
  filterEquals: measure.rows[0]?.equals ?? "",
});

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
  const table = row.source === ReadoutSource.Table;
  const inside = row.within === ReadoutWithin.Inside;
  const measurement = numberOf(row.measurement);
  if (inside && !row.kind) throw new Error(`${row.label || row.key || "A measure"}: what kind of thing is inside? (an AIS is a Neuron's)`);
  return {
    key: measureKeyOf(row.key || row.label),
    label: row.label.trim() || undefined,
    feature: row.source === ReadoutSource.Attribute ? GENERAL_FEATURE : row.feature || GENERAL_FEATURE,
    source: row.source,
    sourceKey: marks ? undefined : row.sourceKey.trim() || undefined,
    // Only data a measurement recorded carries a protocol: scalars and tables, not attributes or marks.
    protocol: (row.source === ReadoutSource.Scalar || table) && !inside ? row.protocol || undefined : undefined,
    unit: marks ? undefined : row.unit.trim() || undefined,
    aggregate: marks ? ReadoutAggregate.Count : row.aggregate,
    range: min === null && max === null ? undefined : { min, max },
    within: row.within,
    kind: inside ? row.kind : undefined,
    ...(table
      ? {
          find: {
            madeWith: row.madeWithApp.trim()
              ? { app: row.madeWithApp.trim(), version: row.madeWithVersion.trim() || undefined }
              : undefined,
            name: row.tableName.trim() || undefined,
            classifies: row.classifiesKind
              ? { kind: row.classifiesKind, feature: row.classifiesFeature.trim() || GENERAL_FEATURE }
              : undefined,
            measurement: measurement ?? undefined,
          },
          pick: row.pick,
          rows: row.filterColumn.trim() ? [{ column: row.filterColumn.trim(), equals: row.filterEquals }] : [],
        }
      : {}),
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
  [ReadoutPick.Only]: "only one table",
  [ReadoutPick.First]: "the oldest table",
  [ReadoutPick.Latest]: "the newest table",
};

/** A TABLE measure's find rule in words: `made with x 0.5 · named "Organelles" · 2nd measurement`. */
export const findText = (measure: ReadoutMeasureFragment): string => {
  const find = measure.find;
  const parts = [
    find?.madeWith ? `made with ${find.madeWith.app}${find.madeWith.version ? ` ${find.madeWith.version}` : ""}` : null,
    find?.name ? `named “${find.name}”` : null,
    find?.classifies ? `keyed by a mask of ${find.classifies.feature}` : null,
    find?.measurement ? `measurement ${find.measurement}` : null,
    ...measure.rows.map((r) => `${r.column} = ${r.equals}`),
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : "any table under its data";
};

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
