import { BarcodeSymbology, type BehaviourInput, BehaviourType, type DetailEntityKindFragment, ParameterType, type RelationTypeRefFragment } from "../../api/graphql";
import { blankDeclaration, type DeclarationRow } from "../../forms/entity/ParameterDeclarations";
import { COLUMN_TYPE, type ColumnBehaviour, DEFAULT_COLUMN, encodesInputOf } from "./behaviours";
import { vectorOf } from "../../forms/entity/parameterFields";
import { keyOf } from "./parameterKeys";

/**
 * One behaviour as a kind's schema page holds it while it is edited: every
 * type's fields side by side, the ones its type reads used. `each` is
 * "different for each one": a column it fills (`attribute`), or for RELATES
 * each one's own relations.
 */
export type BehaviourDraft = {
  type: BehaviourType;
  each: boolean;
  attribute: string;
  target: string | null;
  relation: RelationTypeRefFragment | null;
  excitation: string;
  emission: string;
  absorbance: string;
  vector: string;
  expiresOn: string;
  temperature: number | string | null;
  note: string;
  vendor: string;
  catalogNumber: string;
  packSize: string;
  url: string;
  symbology: BarcodeSymbology;
  promoter: string | null;
  needs: string[];
};

export type SchemaValues = { columns: DeclarationRow[]; behaviours: BehaviourDraft[] };

export const blankBehaviour = (type: BehaviourType): BehaviourDraft => ({
  type,
  each: false,
  attribute: "",
  target: null,
  relation: null,
  excitation: "",
  emission: "",
  absorbance: "",
  vector: "",
  expiresOn: "",
  temperature: null,
  note: "",
  vendor: "",
  catalogNumber: "",
  packSize: "",
  url: "",
  symbology: BarcodeSymbology.DataMatrix,
  promoter: null,
  needs: [],
});

export const behaviourDraftOf = (b: DetailEntityKindFragment["behaviours"][number]): BehaviourDraft => ({
  type: b.type,
  each: b.perEntity,
  attribute: b.attribute ?? "",
  target: b.target?.id ?? null,
  relation: b.relation ?? null,
  excitation: b.excitation ?? "",
  emission: b.emission ?? "",
  absorbance: b.absorbance ?? "",
  vector: b.stainVector?.join(", ") ?? "",
  expiresOn: b.expiresOn ?? "",
  temperature: b.storageConditions?.temperature ?? null,
  note: b.storageConditions?.note ?? "",
  vendor: b.offer?.vendor ?? "",
  catalogNumber: b.offer?.catalogNumber ?? "",
  packSize: b.offer?.packSize ?? "",
  url: b.offer?.url ?? "",
  symbology: b.barcodeSymbology ?? BarcodeSymbology.DataMatrix,
  promoter: b.promoter?.id ?? null,
  needs: b.needs.map(({ id }) => id),
});

/** Whether a behaviour can be different for each one in a column of its own. */
export const fillsColumn = (type: BehaviourType): type is ColumnBehaviour => type in COLUMN_TYPE;

/** The column key a draft fills, if it fills one. */
export const filledColumn = (d: Pick<BehaviourDraft, "type" | "each" | "attribute">): string | undefined =>
  d.each && fillsColumn(d.type) && d.attribute ? keyOf(d.attribute) : undefined;

/**
 * The column a behaviour made different for each one goes in: its default
 * (`expires_on`) when the kind has it, of the right sort and free; else a new
 * one by that name (`expires_on_2` if taken). `columns` is returned with it
 * added when it is new.
 */
export const columnFor = (
  type: ColumnBehaviour,
  columns: DeclarationRow[],
  taken: ReadonlySet<string>,
): { key: string; columns: DeclarationRow[] } => {
  const sort = COLUMN_TYPE[type];
  const fallback = DEFAULT_COLUMN[type];
  const existing = columns.find((c) => keyOf(c.key) === fallback);
  if (existing && existing.type === sort && !taken.has(fallback)) return { key: fallback, columns };
  const keys = new Set(columns.map((c) => keyOf(c.key)));
  let key = fallback;
  for (let n = 2; keys.has(key); n++) key = `${fallback}_${n}`;
  return { key, columns: [...columns, { ...blankDeclaration(), key, type: sort }] };
};

const WHAT: Record<BehaviourType, string> = {
  [BehaviourType.Binds]: "binds",
  [BehaviourType.Bears]: "carries",
  [BehaviourType.Fluoresces]: "fluoresces",
  [BehaviourType.Stains]: "stains",
  [BehaviourType.Expires]: "expires",
  [BehaviourType.Relates]: "relates",
  [BehaviourType.Storable]: "is stored",
  [BehaviourType.Orderable]: "is ordered",
  [BehaviourType.Quantified]: "is counted",
  [BehaviourType.Identifiable]: "is identifiable",
  [BehaviourType.Barcoded]: "has barcodes",
  [BehaviourType.Encodes]: "encodes",
};

/** A draft as the input `updateEntityKind` takes; one missing what its type needs is refused in a sentence. */
export const behaviourInputOf = (d: BehaviourDraft, label: string): BehaviourInput => {
  if (d.type === BehaviourType.Relates) {
    if (!d.relation) throw new Error(`Pick how ${label} relates.`);
    if (d.each) return { each: { type: d.type, relation: d.relation.id } };
    if (!d.target) throw new Error(`Pick the kind every ${label} ${d.relation.label.toLowerCase()}, or make it different for each.`);
    return { relates: { relation: d.relation.id, target: d.target } };
  }
  if (d.type === BehaviourType.Storable) {
    const raw = d.temperature === null || d.temperature === "" ? undefined : Number(d.temperature);
    if (raw !== undefined && Number.isNaN(raw)) throw new Error("The temperature it is kept at is a number, in °C: −20.");
    return { storable: { temperature: raw, note: d.note.trim() || undefined } };
  }
  if (d.type === BehaviourType.Orderable) {
    if (!d.vendor.trim()) throw new Error(`Say who sells ${label}: its vendor.`);
    const or = (text: string) => text.trim() || undefined;
    return { orderable: { vendor: d.vendor.trim(), catalogNumber: or(d.catalogNumber), packSize: or(d.packSize), url: or(d.url) } };
  }
  if (d.type === BehaviourType.Barcoded) return { barcoded: { symbology: d.symbology } };
  if (d.each) {
    if (!d.attribute) throw new Error(`Say which column holds what each ${label} ${WHAT[d.type]}.`);
    return { each: { type: d.type, attribute: keyOf(d.attribute) } };
  }
  if (d.type === BehaviourType.Fluoresces) {
    if (!d.emission.trim()) throw new Error(`Say where ${label} fluoresces: its emission peak, like 519 nm.`);
    return { fluoresces: { emission: d.emission.trim(), excitation: d.excitation.trim() || undefined } };
  }
  if (d.type === BehaviourType.Stains) {
    if (!d.absorbance.trim() && !d.vector.trim()) throw new Error(`Say how ${label} stains: its absorbance peak, its stain vector or both.`);
    return { stains: { absorbance: d.absorbance.trim() || undefined, vector: d.vector.trim() ? vectorOf(d.vector, "A stain vector") : undefined } };
  }
  if (d.type === BehaviourType.Expires) {
    if (!d.expiresOn.trim()) throw new Error(`Say the day every ${label} expires, or make it different for each.`);
    return { expires: d.expiresOn.trim() };
  }
  if (!d.target) throw new Error(`Pick what ${label} ${WHAT[d.type]}.`);
  if (d.type === BehaviourType.Encodes) return encodesInputOf({ product: d.target, promoter: d.promoter, needs: d.needs });
  return d.type === BehaviourType.Binds ? { binds: d.target } : { bears: d.target };
};

const day = (offset: number) => {
  const at = new Date();
  at.setDate(at.getDate() + offset);
  return at.toISOString().slice(0, 10);
};

/** A made-up value for row `i` of the preview, of the column's sort. */
export const fakeValue = (column: { type: ParameterType; choices?: readonly { value: string }[] | null }, i: number): unknown => {
  switch (column.type) {
    case ParameterType.Float:
      return [12.5, 8.25, 31][i % 3];
    case ParameterType.Int:
      return [3, 7, 12][i % 3];
    case ParameterType.Bool:
      return i % 2 === 0;
    case ParameterType.Choice:
      return column.choices?.length ? column.choices[i % column.choices.length].value : "";
    case ParameterType.Date:
      // Soon, later, far off: an expiry column shows all three hints.
      return day([12, 60, 400][i % 3]);
    case ParameterType.Kinds:
      return ["a", "b", "c"].slice(0, (i % 3) + 1);
    case ParameterType.Peaks:
      return [
        { excitation: 488, emission: 519 },
        { excitation: 561, emission: 594 },
        { emission: 461 },
      ][i % 3];
    case ParameterType.Stain:
      return [{ absorbance: 550, vector: [0.65, 0.7, 0.29] }, { absorbance: 525, vector: [0.07, 0.99, 0.11] }, { vector: [0.27, 0.57, 0.78] }][i % 3];
    default:
      return ["alpha", "beta", "gamma"][i % 3];
  }
};
