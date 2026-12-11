import { withUnit } from "@/core/util/units";
import { type EntityFilter, type EntityOrder, Ordering, type ParameterFragment, ParameterType } from "../../api/graphql";
import { attributeText, columnLabel, keyLabel } from "./parameterKeys";

/**
 * A kind's entities as a sheet: which columns it has, the order and the filter the server
 * answers with. Nothing is sorted or filtered in the browser: the table holds one page.
 */

/** How many entities one page holds. */
export const SHEET_LIMIT = 300;

export type SheetColumnKind = "name" | "attribute" | "storedIn" | "partOf" | "reference" | "made";

export type SheetColumn = {
  /** `name`, `a:<key>` for an attribute, else the kind of column. */
  id: string;
  kind: SheetColumnKind;
  label: string;
  /** An attribute column's declaration. */
  spec?: ParameterFragment;
  /** The server can order by it. */
  sortable: boolean;
  /** Hiding it leaves the rows unnamed: the name stays. */
  hideable: boolean;
};

export type SheetSortDirection = "asc" | "desc";
export type SheetSort = { column: string; direction: SheetSortDirection } | null;

/** What narrows the rows, each answered by the server (`EntityFilter`). */
export type SheetFilters = {
  /** Attribute key → the value it must hold (`has`). */
  has: Readonly<Record<string, unknown>>;
  /** The tag contains this (`reference.iContains`). */
  reference?: string;
  /** Stored somewhere now, or put nowhere (`stored`). */
  stored?: boolean;
};

export const NO_FILTERS: SheetFilters = { has: {} };

export const attributeColumnId = (key: string) => `a:${key}`;

/**
 * Attribute types a value can be ordered by and matched against: one comparable value each.
 * Kinds, peaks and stains are several things at once.
 */
const SCALAR_TYPES: ReadonlySet<ParameterType> = new Set([
  ParameterType.Bool,
  ParameterType.Choice,
  ParameterType.Date,
  ParameterType.Float,
  ParameterType.Int,
  ParameterType.String,
]);

export const isScalarAttribute = (spec: Pick<ParameterFragment, "type">) => SCALAR_TYPES.has(spec.type);

/** The sheet's columns, in order: the name, each attribute, where it is kept (if stored), part of, tag, made. */
export const sheetColumns = (attributes: readonly ParameterFragment[], stored: boolean): SheetColumn[] => [
  { id: "name", kind: "name", label: "Name", sortable: true, hideable: false },
  ...attributes.map((spec) => ({
    id: attributeColumnId(spec.key),
    kind: "attribute" as const,
    label: withUnit(columnLabel(spec), spec.unit),
    spec,
    sortable: isScalarAttribute(spec),
    hideable: true,
  })),
  ...(stored ? [{ id: "storedIn", kind: "storedIn" as const, label: "Stored in", sortable: false, hideable: true }] : []),
  { id: "partOf", kind: "partOf", label: "Part of", sortable: true, hideable: true },
  { id: "reference", kind: "reference", label: "Tag", sortable: true, hideable: true },
  { id: "made", kind: "made", label: "Made", sortable: true, hideable: true },
];

/** Newest first, until a column says otherwise. */
export const DEFAULT_ORDER: EntityOrder[] = [{ createdAt: Ordering.Desc }];

/**
 * The server's order for a sorted column. A value nobody set sorts last either way; ties
 * fall back to the name, so a page boundary never splits them at random.
 */
export const orderOf = (sort: SheetSort, columns: readonly SheetColumn[]): EntityOrder[] => {
  const column = sort && columns.find((entry) => entry.id === sort.column);
  if (!sort || !column?.sortable) return DEFAULT_ORDER;
  const order = sort.direction === "asc" ? Ordering.AscNullsLast : Ordering.DescNullsLast;
  const byName: EntityOrder = { name: Ordering.Asc };
  switch (column.kind) {
    case "name":
      return [{ name: order }, { id: Ordering.Asc }];
    case "made":
      return [{ createdAt: order }];
    case "reference":
      return [{ reference: order }, byName];
    case "partOf":
      return [{ partOf: order }, byName];
    case "attribute":
      return column.spec ? [{ attribute: { key: column.spec.key, order } }, byName] : DEFAULT_ORDER;
    default:
      return DEFAULT_ORDER;
  }
};

/** The server's filter: the kind, and only what narrows (an unset key is no filter). */
export const filterOf = (kind: string, search: string, filters: SheetFilters): EntityFilter => {
  const has = Object.entries(filters.has).map(([attribute, equals]) => ({ attribute, equals }));
  const needle = search.trim();
  const reference = filters.reference?.trim();
  return {
    kind,
    ...(needle ? { search: needle } : {}),
    ...(has.length ? { has } : {}),
    ...(reference ? { reference: { iContains: reference } } : {}),
    ...(filters.stored !== undefined ? { stored: filters.stored } : {}),
  };
};

export const hasFilters = (filters: SheetFilters) =>
  Object.keys(filters.has).length > 0 || !!filters.reference?.trim() || filters.stored !== undefined;

/** Whether a column narrows the rows: its pill and header are tinted. */
export const columnFiltered = (column: SheetColumn, filters: SheetFilters) =>
  column.kind === "attribute"
    ? !!column.spec && column.spec.key in filters.has
    : column.kind === "reference"
      ? !!filters.reference?.trim()
      : column.kind === "storedIn"
        ? filters.stored !== undefined
        : false;

/** One chip per filter, said as a sentence part: "sex is female", "tag contains 22". */
export type FilterChip = { id: string; text: string; clear: (filters: SheetFilters) => SheetFilters };

export const filterChips = (filters: SheetFilters, attributes: readonly ParameterFragment[]): FilterChip[] => [
  ...Object.entries(filters.has).map(([key, value]) => {
    const spec = attributes.find((entry) => entry.key === key);
    const shown = spec ? attributeText(spec, value) : String(value);
    return {
      id: `has:${key}`,
      text: `${spec ? columnLabel(spec) : keyLabel(key)} is ${shown || "—"}`,
      clear: (current: SheetFilters) => {
        const { [key]: _removed, ...has } = current.has;
        return { ...current, has };
      },
    };
  }),
  ...(filters.reference?.trim()
    ? [{ id: "reference", text: `tag contains ${filters.reference.trim()}`, clear: (current: SheetFilters) => ({ ...current, reference: undefined }) }]
    : []),
  ...(filters.stored !== undefined
    ? [{ id: "stored", text: filters.stored ? "stored" : "not put away", clear: (current: SheetFilters) => ({ ...current, stored: undefined }) }]
    : []),
];

/** Sets (or, with undefined, clears) the value an attribute must hold. */
export const withAttributeFilter = (filters: SheetFilters, key: string, value: unknown): SheetFilters => {
  const { [key]: _previous, ...rest } = filters.has;
  return { ...filters, has: value === undefined ? rest : { ...rest, [key]: value } };
};

/** A header click: ascending, then descending, then back to the newest first. */
export const nextSort = (sort: SheetSort, column: string): SheetSort =>
  sort?.column !== column ? { column, direction: "asc" } : sort.direction === "asc" ? { column, direction: "desc" } : null;
