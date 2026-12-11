import { type ParameterFragment, ParameterType } from "../../api/graphql";

/**
 * The server names a parameter, an attribute or a participant by a key of
 * letters, digits and underscores that starts with a letter. People type
 * "is ugly" or "date of birth": this is the key that becomes ("is_ugly").
 * Empty when nothing usable was typed.
 */
export const keyOf = (typed: string): string =>
  typed
    .trim()
    .replace(/[^A-Za-z0-9]+/g, "_")
    .replace(/^[^A-Za-z]+/, "")
    .replace(/_+$/, "");

/** A key as a heading reads: "date_of_birth" → "date of birth". */
export const keyLabel = (key: string): string => key.replace(/_+/g, " ");

/** A column or parameter as a heading reads: its own label when it has one, else its key. */
export const columnLabel = (spec: { key: string; label?: string | null }): string => spec.label?.trim() || keyLabel(spec.key);

type ChoiceLike = { value: string; label?: string | null };

/** A CHOICE's value as it reads: its choice's label when it has one, else the stored value. */
export const choiceText = (choices: readonly ChoiceLike[] | null | undefined, value: string): string =>
  choices?.find((choice) => choice.value === value)?.label?.trim() || value;

/** A recorded value as it reads in a cell: yes/no for a switch, its unit after a number, empty when blank. */
/** Peaks as people write them: "495 → 519 nm", or "519 nm" with no excitation. */
export const peaksText = (value: unknown): string => {
  const peaks = (value ?? {}) as { excitation?: number | null; emission?: number };
  if (peaks.emission == null) return "";
  return peaks.excitation != null ? `${peaks.excitation} → ${peaks.emission} nm` : `${peaks.emission} nm`;
};

/** A stain as people write it: "540 nm · 0.65, 0.70, 0.29". */
export const stainText = (value: unknown): string => {
  const stain = (value ?? {}) as { absorbance?: number | null; vector?: number[] | null };
  return [stain.absorbance != null ? `${stain.absorbance} nm` : "", stain.vector?.map((v) => v.toFixed(2)).join(", ") ?? ""].filter(Boolean).join(" · ");
};

export const attributeText = (
  spec: Pick<ParameterFragment, "type" | "unit"> & { choices?: readonly ChoiceLike[] | null },
  value: unknown,
): string => {
  if (value === null || value === undefined || value === "") return "";
  if (spec.type === ParameterType.Bool) return value ? "yes" : "no";
  if (spec.type === ParameterType.Choice) return choiceText(spec.choices, String(value));
  if (spec.type === ParameterType.Peaks) return peaksText(value);
  if (spec.type === ParameterType.Stain) return stainText(value);
  if (spec.type === ParameterType.Kinds) return Array.isArray(value) ? `${value.length} kind${value.length === 1 ? "" : "s"}` : "";
  return spec.unit ? `${String(value)} ${spec.unit}` : String(value);
};
