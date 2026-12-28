import type { Meaning } from "../valuesText";

/** Whether the values are Hounsfield units: by their unit, however it is spelled, never guessed from their range. */
export const isHounsfield = (meaning: Meaning | null | undefined): boolean =>
  /^(hu|hounsfield([ _]units?)?|\[hnsf'u\])$/i.test(meaning?.unit?.trim() ?? "");

/**
 * Where things lie on the Hounsfield scale. Air and water are what defines it;
 * the others are textbook values, which overlap and shift with the tube's voltage.
 */
export const HOUNSFIELD_MARKS: readonly { label: string; at: number; says: string }[] = [
  { label: "Air", at: -1000, says: "−1000" },
  { label: "Fat", at: -100, says: "about −100" },
  { label: "Water", at: 0, says: "0" },
  { label: "Soft tissue", at: 40, says: "about 40" },
  { label: "Bone", at: 700, says: "300 and up" },
];
