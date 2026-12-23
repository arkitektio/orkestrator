import type { KnownBy } from "@/mikro/api/graphql";
import type { AxisCoords } from "../coords/axisPath";
import { convert, readQuantity } from "./factUnits";

/**
 * What a setting was at one position, worked out here.
 *
 * A fact says each setting once for the whole dataset, as a value over its axes
 * (mikro's `factkit/values.py`). This is the same reading of it, so a probe
 * fetches the facts once and asks the server nothing per point — the way an
 * attribute plan is fetched once and run on hover. `factValue.test.ts` holds it
 * to answers the server gave.
 */

type RangeLike = { axis: string; start?: number | null; stop?: number | null };

/** Any member of the `FactValue` union, to any depth. Told apart by `__typename`. */
export type FactValueLike = {
  __typename?:
    | "ConstantValue"
    | "LinearValue"
    | "ListValue"
    | "PiecesValue"
    | "LookupValue"
    | "SumValue";
  knownBy?: KnownBy | null;
  // ConstantValue
  quantity?: string | null;
  number?: number | null;
  text?: string | null;
  flag?: boolean | null;
  // LinearValue
  axis?: string;
  start?: string;
  stop?: string | null;
  step?: string | null;
  // ListValue
  axes?: readonly string[];
  numbers?: readonly (number | null)[] | null;
  unit?: string | null;
  texts?: readonly (string | null)[] | null;
  flags?: readonly (boolean | null)[] | null;
  // LookupValue
  dataset?: string;
  low?: number;
  high?: number;
  // SumValue
  values?: readonly FactValueLike[];
  // PiecesValue
  pieces?: readonly { where: readonly RangeLike[]; value: FactValueLike }[];
};

/** From where to where a value holds along each axis, the end excluded. */
export type Extent = Readonly<Record<string, readonly [number, number]>>;

export type FactScalar =
  | { number: number; unit: string | null }
  | { text: string }
  | { flag: boolean };

export type FactAnswer = {
  /** Null: not known there. */
  scalar: FactScalar | null;
  /** The axes the position leaves out and the value depends on. */
  needs: readonly string[];
  /** Where to read it: an array dataset, and the position along its axes. */
  lookup: { dataset: string; at: AxisCoords; unit: string | null } | null;
  knownBy: KnownBy | null;
};

const answered = (scalar: FactScalar | null): FactAnswer => ({
  scalar,
  needs: [],
  lookup: null,
  knownBy: null,
});
const needing = (needs: readonly string[]): FactAnswer => ({
  ...answered(null),
  needs: [...new Set(needs)],
});

/** A whole dataset's extent, off its axes and its shape. */
export const extentOf = (dataset: {
  axisNames: readonly string[];
  shape: readonly number[];
}): Extent =>
  Object.fromEntries(dataset.axisNames.map((axis, i) => [axis, [0, dataset.shape[i] ?? 0] as const]));

const constant = (value: FactValueLike): FactScalar | null => {
  if (value.quantity != null) return readQuantity(value.quantity);
  if (value.number != null) return { number: value.number, unit: null };
  if (value.text != null) return { text: value.text };
  return value.flag != null ? { flag: value.flag } : null;
};

const linear = (value: FactValueLike, position: AxisCoords, extent: Extent): FactAnswer => {
  const axis = value.axis ?? "";
  const at = position[axis];
  if (at === undefined) return needing([axis]);
  const range = extent[axis];
  const first = readQuantity(value.start ?? "");
  const end = readQuantity(value.step ?? value.stop ?? "");
  if (!range || !first || !end) return answered(null);
  const [index, size] = [at - range[0], range[1] - range[0]];
  const other = convert(end.number, end.unit, first.unit, value.step != null);
  if (other === null) return answered(null);
  let number: number;
  if (value.step != null) number = first.number + index * other;
  else if (index === size - 1 && size > 1) number = other;
  else number = first.number + ((other - first.number) * index) / Math.max(size - 1, 1);
  return answered({ number, unit: first.unit });
};

const listed = (value: FactValueLike, position: AxisCoords, extent: Extent): FactAnswer => {
  const axes = value.axes ?? [];
  const missing = axes.filter((axis) => position[axis] === undefined);
  if (missing.length > 0) return needing(missing);
  let index = 0;
  // The last axis runs fastest.
  for (const axis of axes) {
    const range = extent[axis];
    if (!range) return answered(null);
    index = index * (range[1] - range[0]) + position[axis] - range[0];
  }
  const number = value.numbers?.[index];
  if (number != null) return answered({ number, unit: value.unit ?? null });
  const text = value.texts?.[index];
  if (text != null) return answered({ text });
  const flag = value.flags?.[index];
  return answered(flag != null ? { flag } : null);
};

const lookedUp = (value: FactValueLike, position: AxisCoords, extent: Extent): FactAnswer => {
  const axes = value.axes ?? [];
  const missing = axes.filter((axis) => position[axis] === undefined);
  if (missing.length > 0) return needing(missing);
  const at = Object.fromEntries(axes.map((axis) => [axis, position[axis] - (extent[axis]?.[0] ?? 0)]));
  return {
    ...answered(null),
    lookup: { dataset: value.dataset ?? "", at, unit: value.unit ?? null },
  };
};

/** The part of an extent a piece covers. Its range counts from the extent's start. */
export const pieceExtent = (where: readonly RangeLike[], extent: Extent): Extent => {
  const kept: Record<string, readonly [number, number]> = { ...extent };
  for (const { axis, start, stop } of where) {
    const [first, last] = extent[axis] ?? [0, 0];
    kept[axis] = [first + (start ?? 0), stop == null ? last : first + stop];
  }
  return kept;
};

const inPieces = (value: FactValueLike, position: AxisCoords, extent: Extent): FactAnswer => {
  const needs: string[] = [];
  for (const piece of value.pieces ?? []) {
    const box = pieceExtent(piece.where, extent);
    const named = piece.where.map((range) => range.axis);
    const elsewhere = named.some((axis) => {
      const at = position[axis];
      return at !== undefined && (at < box[axis][0] || at >= box[axis][1]);
    });
    if (elsewhere) continue;
    // A piece over all of an axis holds wherever along it the position is.
    const open = named.filter(
      (axis) =>
        position[axis] === undefined &&
        (box[axis][0] !== extent[axis]?.[0] || box[axis][1] !== extent[axis]?.[1]),
    );
    if (open.length === 0) return factValueAt(piece.value, position, box);
    needs.push(...open);
  }
  return needing(needs);
};

/** The unit a value is said in: that of its first piece, or of its first part. */
export const unitOf = (value: FactValueLike): string | null => {
  if (value.pieces?.length) return unitOf(value.pieces[0].value);
  if (value.values?.length) return unitOf(value.values[0]);
  const said = value.quantity ?? value.start;
  return said != null ? (readQuantity(said)?.unit ?? null) : (value.unit ?? null);
};

const summed = (value: FactValueLike, position: AxisCoords, extent: Extent): FactAnswer => {
  const parts = value.values ?? [];
  const answers = parts.map((part) => factValueAt(part, position, extent));
  const needs = answers.flatMap((answer) => answer.needs);
  if (needs.length > 0) return needing(needs);
  const unit = unitOf(value);
  let number = 0;
  for (const { scalar } of answers) {
    if (!scalar || !("number" in scalar)) return answered(null);
    const added = convert(scalar.number, scalar.unit, unit, true);
    if (added === null) return answered(null);
    number += added;
  }
  const known = new Set(answers.map((answer) => answer.knownBy));
  return {
    ...answered({ number, unit }),
    knownBy: known.size === 1 ? answers[0].knownBy : null,
  };
};

const answerOf = (value: FactValueLike, position: AxisCoords, extent: Extent): FactAnswer => {
  switch (value.__typename) {
    case "ConstantValue":
      return answered(constant(value));
    case "LinearValue":
      return linear(value, position, extent);
    case "ListValue":
      return listed(value, position, extent);
    case "LookupValue":
      return lookedUp(value, position, extent);
    case "PiecesValue":
      return inPieces(value, position, extent);
    case "SumValue":
      return summed(value, position, extent);
    default:
      // A kind this version does not know: not known, rather than a guess.
      return answered(null);
  }
};

/** What a value is at a position, and how that is known. */
export const factValueAt = (
  value: FactValueLike,
  position: AxisCoords,
  extent: Extent,
): FactAnswer => {
  const answer = answerOf(value, position, extent);
  if ((!answer.scalar && !answer.lookup) || answer.knownBy) return answer;
  return { ...answer, knownBy: value.knownBy ?? null };
};
