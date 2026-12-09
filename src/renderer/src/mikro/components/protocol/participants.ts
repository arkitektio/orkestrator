import { Boxes, FlaskConical, PackagePlus } from "lucide-react";
import { KindCategory, RoleDirection } from "../../api/graphql";
import { CATEGORY_LABEL } from "../entity/categories";
import type { Glyph } from "../entity/reagentIcons";
import { CATEGORY_ICON } from "../knowledge/icons";
import { type KindRef, type RoleRow, countOf } from "./protocolForm";

/** What can be added to a protocol: a reagent, a subject, a specimen, a structure, or kinds named outright. */
export type ParticipantSort = KindCategory.Reagent | KindCategory.Subject | KindCategory.Specimen | KindCategory.Structure | "KINDS";

export const PARTICIPANT_SORTS: readonly { value: ParticipantSort; label: string; hint: string; made: string; icon: Glyph }[] = [
  { value: KindCategory.Subject, label: "A subject", hint: "The animal, the patient, the plant", made: "A new animal: a pup, a clone", icon: CATEGORY_ICON[KindCategory.Subject] },
  { value: KindCategory.Specimen, label: "A specimen", hint: "A slice, a culture, a biopsy", made: "A slice cut, a culture started", icon: CATEGORY_ICON[KindCategory.Specimen] },
  { value: KindCategory.Reagent, label: "A reagent", hint: "An antibody, a dye, a virus, a drug", made: "A mix, a dilution, a prep", icon: FlaskConical },
  { value: KindCategory.Structure, label: "A structure", hint: "A cell, a nucleus, a synapse", made: "A cell picked out, a spine found", icon: CATEGORY_ICON[KindCategory.Structure] },
  { value: "KINDS", label: "Something else", hint: "Name the kinds yourself", made: "Name the kinds yourself", icon: Boxes },
];

const WORD: Record<ParticipantSort, string> = {
  [KindCategory.Subject]: "subject",
  [KindCategory.Specimen]: "specimen",
  [KindCategory.Reagent]: "reagent",
  [KindCategory.Structure]: "structure",
  KINDS: "participant",
};

/** A role key from a label: a word starting with a letter ("10x buffer" is "x_buffer"), else nothing. */
export const roleKeyOf = (label: string) =>
  label
    .replace(/[^A-Za-z0-9]+/g, "_")
    .replace(/^[^A-Za-z]+/, "")
    .replace(/_+$/, "")
    .toLowerCase();

/** A name nobody has yet: "reagent", then "reagent2". From its one named kind ("slice") or, naming none, its one tag ("antibody"). */
export const participantName = (sort: ParticipantSort, kinds: readonly KindRef[], taken: readonly string[], tags: readonly string[] = []): string => {
  const one = kinds.length === 1 ? kinds[0]!.label : kinds.length === 0 && tags.length === 1 ? tags[0]! : "";
  return freshName(roleKeyOf(one) || WORD[sort], taken);
};

/** `base`, or `base2`, `base3`…: the first nobody in `taken` goes by (case aside). */
export const freshName = (base: string, taken: readonly string[]): string => {
  const used = new Set(taken.map((name) => name.trim().toLowerCase()));
  if (!used.has(base.toLowerCase())) return base;
  for (let n = 2; ; n += 1) if (!used.has(`${base}${n}`.toLowerCase())) return `${base}${n}`;
};

/** The row a pick becomes: kinds named win over the whole category. */
export const participantRow = (pick: { sort: ParticipantSort; direction: RoleDirection; kinds: KindRef[]; tags?: string[]; min: string; max: string; key: string }): RoleRow => ({
  key: pick.key.trim(),
  direction: pick.direction,
  kinds: pick.kinds,
  tags: pick.tags ?? [],
  category: pick.sort === "KINDS" || pick.kinds.length > 0 || (pick.tags ?? []).length > 0 ? "ANY" : pick.sort,
  min: pick.min,
  max: pick.max,
  parameters: [],
});

const HOW_MANY = { one: "one", some: "one or more", any: "any number of" } as const;

/** "One Mouse", "any number of reagents", "2 to 4 Slice or Culture", "one of anything". */
export const participantSentence = (row: Pick<RoleRow, "kinds" | "category" | "min" | "max"> & { tags?: readonly string[] }): string => {
  const count = countOf(row);
  const many = count === "custom" ? (row.max === "" ? `at least ${row.min || 0}` : `${row.min || 0} to ${row.max}`) : HOW_MANY[count];
  const named = [...row.kinds.map((kind) => kind.label), ...(row.tags ?? [])];
  if (named.length > 0) return `${many} ${named.join(" or ")}`;
  if (row.category === "ANY") return count === "one" ? "one of anything" : `${many} things`;
  const word = CATEGORY_LABEL[row.category].toLowerCase();
  return `${many} ${count === "one" ? word : `${word}s`}`;
};

export const participantIcon = (row: Pick<RoleRow, "direction" | "category" | "kinds">): Glyph => {
  if (row.category !== "ANY") return CATEGORY_ICON[row.category];
  if (row.direction === RoleDirection.Out) return PackagePlus;
  return row.direction === RoleDirection.Applied ? FlaskConical : Boxes;
};
