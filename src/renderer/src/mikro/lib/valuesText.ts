import { formatUnit } from "@/core/util/units";
import { anchorSaying, type Pinned } from "./anchorSays";

export type Meaning = { quantity: string; unit?: string | null };

/** "Distance, µm" */
export const meaningText = ({ quantity, unit }: Meaning): string => {
  const name = quantity.toLowerCase().replaceAll("_", " ");
  const shown = formatUnit(unit);
  return `${name[0].toUpperCase()}${name.slice(1)}${shown ? `, ${shown}` : ""}`;
};

/**
 * What the values are of where these positions are picked, as whoever made them
 * said: "Distance, µm". Null: nobody said, or not of all that is picked.
 */
export const valuesText = (
  anchors: readonly (Pinned & { meaning?: Meaning | null })[],
  picked: readonly { axis: string; value: number }[],
): string | null => {
  const meaning = anchorSaying(anchors, picked, (anchor) => anchor.meaning)?.meaning;
  return meaning ? meaningText(meaning) : null;
};
