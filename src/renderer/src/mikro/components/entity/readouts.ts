import {
  type KindMeasuresFragment,
  ReadoutAggregate,
  type ReadoutMeasureFragment,
  type ReadoutMeasureInput,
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
  const inside = row.within === ReadoutWithin.Inside;
  if (inside && !row.kind) throw new Error(`${row.label || row.key || "A measure"}: what kind of thing is inside? (an AIS is a Neuron's)`);
  return {
    key: measureKeyOf(row.key || row.label),
    label: row.label.trim() || undefined,
    feature: row.source === ReadoutSource.Attribute ? GENERAL_FEATURE : row.feature || GENERAL_FEATURE,
    source: row.source,
    sourceKey: marks ? undefined : row.sourceKey.trim() || undefined,
    // Only data a measurement recorded carries a protocol: scalars, not attributes or marks.
    protocol: row.source === ReadoutSource.Scalar && !inside ? row.protocol || undefined : undefined,
    unit: marks ? undefined : row.unit.trim() || undefined,
    aggregate: marks ? ReadoutAggregate.Count : row.aggregate,
    range: min === null && max === null ? undefined : { min, max },
    within: row.within,
    kind: inside ? row.kind : undefined,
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
};

/** A cell as text: `31.2 µm`, a code, or nothing. */
export const cellText = (cell: { value?: number | null; unit?: string | null; code?: string | null }): string | null => {
  if (cell.code != null) return cell.code;
  if (cell.value == null) return null;
  const value = Number.isInteger(cell.value) ? String(cell.value) : cell.value.toPrecision(4).replace(/\.?0+$/, "");
  return cell.unit ? `${value} ${cell.unit}` : value;
};
