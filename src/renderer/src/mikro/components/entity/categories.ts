import { KindCategory } from "../../api/graphql";

/** What a kind's entities are, as people say it. */
export const CATEGORY_LABEL: Record<KindCategory, string> = {
  [KindCategory.Specimen]: "Specimen",
  [KindCategory.Structure]: "Structure",
  [KindCategory.Reagent]: "Reagent",
};

export const CATEGORY_HINT: Record<KindCategory, string> = {
  [KindCategory.Specimen]: "measured: an animal, a patient, a slice, a well",
  [KindCategory.Structure]: "found in a specimen: a cell, the hippocampus, MAP2",
  [KindCategory.Reagent]: "applied to a specimen: an antibody lot, a virus prep, a dye",
};

export const CATEGORY_OPTIONS = Object.values(KindCategory).map((value) => ({
  value,
  label: `${CATEGORY_LABEL[value]}: ${CATEGORY_HINT[value]}`,
}));
