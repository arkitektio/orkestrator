import { KindCategory } from "../../api/graphql";

/** What a kind's entities are, as people say it. */
export const CATEGORY_LABEL: Record<KindCategory, string> = {
  [KindCategory.Subject]: "Subject",
  [KindCategory.Specimen]: "Specimen",
  [KindCategory.Structure]: "Structure",
  [KindCategory.Region]: "Region",
  [KindCategory.Reagent]: "Reagent",
  [KindCategory.Other]: "Other",
};

export const CATEGORY_HINT: Record<KindCategory, string> = {
  [KindCategory.Subject]: "studied whole: an animal, a patient, a cell line",
  [KindCategory.Specimen]: "taken for measuring: a slice, a biopsy, a well",
  [KindCategory.Structure]: "found within: a cell, a nucleus, a synapse",
  [KindCategory.Region]: "a place a measurement names: the hippocampus, the head",
  [KindCategory.Reagent]: "used in a protocol: an antibody lot, a virus prep, a fixative",
  [KindCategory.Other]: "anything else: a marker, a device",
};

export const CATEGORY_OPTIONS = Object.values(KindCategory).map((value) => ({
  value,
  label: `${CATEGORY_LABEL[value]}: ${CATEGORY_HINT[value]}`,
}));
