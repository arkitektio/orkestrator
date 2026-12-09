import { KindSource } from "../../api/graphql";

/**
 * What a reagent is, as someone at the bench says it. Nothing of this is
 * stored: a kind only records what it binds, what it bears, how it fluoresces and
 * where it is listed. The type picks the questions the new-reagent form asks,
 * and is read back off those facts to pick the icon a kind is shown with.
 */
export type ReagentType = "primary" | "secondary" | "dye" | "protein" | "molecule" | "other";

export const REAGENT_TYPES: { value: ReagentType; label: string; hint: string; database: KindSource | null }[] = [
  { value: "primary", label: "Primary antibody", hint: "binds a protein", database: KindSource.AntibodyRegistry },
  { value: "secondary", label: "Secondary antibody", hint: "binds another antibody", database: KindSource.AntibodyRegistry },
  { value: "dye", label: "Dye or stain", hint: "DAPI, phalloidin, a lectin", database: KindSource.Fpbase },
  { value: "protein", label: "Fluorescent protein", hint: "EGFP, mCherry", database: KindSource.Fpbase },
  { value: "molecule", label: "Compound", hint: "a drug, a fixative", database: KindSource.Pubchem },
  { value: "other", label: "Something else", hint: "a virus prep, a buffer", database: null },
];

export const REAGENT_LABEL = Object.fromEntries(REAGENT_TYPES.map((type) => [type.value, type.label])) as Record<
  ReagentType,
  string
>;

export const SOURCE_LABEL: Record<KindSource, string> = {
  [KindSource.AntibodyRegistry]: "Antibody Registry",
  [KindSource.Fpbase]: "FPbase",
  [KindSource.Pubchem]: "PubChem",
  [KindSource.Uniprot]: "UniProt",
};

/** What each database lists, for the search box that asks it. */
export const SOURCE_HOLDS: Record<KindSource, string> = {
  [KindSource.AntibodyRegistry]: "antibodies, by name, target or RRID",
  [KindSource.Fpbase]: "dyes and fluorescent proteins",
  [KindSource.Pubchem]: "compounds",
  [KindSource.Uniprot]: "proteins",
};

/** How an entry is cited: `RRID:AB_2534096`, `UniProt P11137`. */
export const citeIdentifier = (identifier: { source: KindSource; accession: string }) =>
  identifier.source === KindSource.AntibodyRegistry
    ? `RRID:${identifier.accession.replace(/^RRID:/i, "")}`
    : identifier.source === KindSource.Pubchem
      ? `PubChem ${identifier.accession}`
      : `${SOURCE_LABEL[identifier.source]} ${identifier.accession}`;

type KindFacts = {
  binds: readonly { label: string }[];
  bears: readonly { label: string }[];
  emissionPeak?: unknown;
  smiles?: string | null;
  identifiers: readonly { source: KindSource }[];
};

const isIgG = (kind: { label: string }) => /\bIg[GMAYE]\b/i.test(kind.label);

/**
 * The type a reagent's facts say it is. An antibody bears its species' IgG (or
 * is listed in the Antibody Registry); a secondary is one that binds an IgG.
 * What fluoresces is a dye, or a fluorescent protein when UniProt lists it. What
 * has a structure and does not fluoresce is a compound.
 */
export const reagentTypeOf = (kind: KindFacts): ReagentType => {
  const listed = (source: KindSource) => kind.identifiers.some((identifier) => identifier.source === source);
  if (listed(KindSource.AntibodyRegistry) || kind.bears.some(isIgG))
    return kind.binds.some(isIgG) ? "secondary" : "primary";
  if (kind.emissionPeak) return listed(KindSource.Uniprot) ? "protein" : "dye";
  // A stain with a borne fluorophore: phalloidin-AF647.
  if (kind.binds.length > 0 && kind.bears.length > 0) return "dye";
  if (listed(KindSource.Fpbase)) return "dye";
  if (kind.smiles || listed(KindSource.Pubchem)) return "molecule";
  return "other";
};

export type Candidate = {
  source: KindSource;
  accession: string;
  label: string;
  host?: string | null;
  target?: string | null;
  conjugate?: string | null;
  excitationPeak?: string | null;
  emissionPeak?: string | null;
  organism?: string | null;
  formula?: string | null;
  molecularWeight?: number | null;
};

/** The few facts that tell one search result from the next, in the order a reader wants them. */
export const candidateFacts = (candidate: Candidate): string[] =>
  [
    candidate.host && `raised in ${candidate.host}`,
    candidate.target && `against ${candidate.target}`,
    candidate.conjugate,
    candidate.excitationPeak || candidate.emissionPeak
      ? `${candidate.excitationPeak ?? "?"} → ${candidate.emissionPeak ?? "?"}`
      : null,
    candidate.organism,
    candidate.formula,
    candidate.molecularWeight != null ? `${candidate.molecularWeight} g/mol` : null,
  ].filter((fact): fact is string => !!fact);

/** "Unconjugated" and its spellings are the registry saying an antibody carries nothing. */
export const conjugateOf = (candidate: Candidate): string | null => {
  const said = candidate.conjugate?.trim();
  return !said || /^(un|non)[- ]?conjugated$|^none$|^purified$/i.test(said) ? null : said;
};

const speciesOf = (igg: { label: string }) => igg.label.replace(/\s*\bIg[GMAYE]\b.*$/i, "").trim() || igg.label;

/**
 * A reagent's bonds as a bench scientist reads them. An antibody "bears" its
 * species' IgG in the model; a person says it was raised in that species. So
 * the IgG it bears becomes its host, and what is left of `bears` is what it
 * carries (a dye, a tag).
 */
export const reagentStory = <K extends { label: string }>(kind: { binds: readonly K[]; bears: readonly K[] }) => {
  const igg = kind.bears.find(isIgG);
  return {
    /** The species it was raised in, with the IgG kind that says so. */
    host: igg ? { kind: igg, species: speciesOf(igg) } : null,
    carries: kind.bears.filter((entry) => entry !== igg),
    binds: [...kind.binds],
  };
};

/** "Chicken IgY" → "Chicken": the species a secondary is against, from what a registry calls its target. */
export const targetSpecies = (target: string): string | null => (isIgG({ label: target }) ? speciesOf({ label: target }) : null);
