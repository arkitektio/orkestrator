import { describe, expect, it } from "vitest";
import { KindSource } from "../../api/graphql";
import { candidateFacts, citeIdentifier, conjugateOf, reagentStory, reagentTypeOf, targetSpecies } from "./reagentTypes";

const kind = (facts: Partial<Parameters<typeof reagentTypeOf>[0]>) => ({ binds: [], bears: [], identifiers: [], ...facts });

describe("reagentTypeOf", () => {
  it("reads an antibody off the IgG it bears, a secondary off the IgG it binds", () => {
    expect(reagentTypeOf(kind({ bears: [{ label: "Chicken IgG" }], binds: [{ label: "MAP2" }] }))).toBe("primary");
    expect(
      reagentTypeOf(kind({ bears: [{ label: "Goat IgG" }, { label: "Alexa Fluor 488" }], binds: [{ label: "Chicken IgG" }] })),
    ).toBe("secondary");
    expect(reagentTypeOf(kind({ identifiers: [{ source: KindSource.AntibodyRegistry }] }))).toBe("primary");
  });

  it("reads what fluoresces as a dye, or as a protein when UniProt lists it", () => {
    expect(reagentTypeOf(kind({ emissionPeak: "461 nm", binds: [{ label: "DNA" }] }))).toBe("dye");
    expect(reagentTypeOf(kind({ emissionPeak: "507 nm", identifiers: [{ source: KindSource.Uniprot }] }))).toBe("protein");
    expect(reagentTypeOf(kind({ binds: [{ label: "F-actin" }], bears: [{ label: "Alexa Fluor 647" }] }))).toBe("dye");
  });

  it("reads a structure that does not fluoresce as a compound, and the rest as something else", () => {
    expect(reagentTypeOf(kind({ smiles: "C=O" }))).toBe("molecule");
    expect(reagentTypeOf(kind({}))).toBe("other");
  });
});

describe("candidates", () => {
  it("lists the facts that tell results apart", () => {
    expect(
      candidateFacts({ source: KindSource.AntibodyRegistry, accession: "AB_1", label: "x", host: "Goat", target: "Chicken IgY", conjugate: "Alexa Fluor 488" }),
    ).toEqual(["raised in Goat", "against Chicken IgY", "Alexa Fluor 488"]);
    expect(candidateFacts({ source: KindSource.Fpbase, accession: "egfp", label: "EGFP", excitationPeak: "488 nm", emissionPeak: "507 nm" })).toEqual([
      "488 nm → 507 nm",
    ]);
    expect(candidateFacts({ source: KindSource.Pubchem, accession: "712", label: "Formaldehyde", formula: "CH2O", molecularWeight: 30.03 })).toEqual([
      "CH2O",
      "30.03 g/mol",
    ]);
  });

  it("takes 'unconjugated' as carrying nothing", () => {
    const base = { source: KindSource.AntibodyRegistry, accession: "AB_1", label: "x" };
    expect(conjugateOf({ ...base, conjugate: "Unconjugated" })).toBeNull();
    expect(conjugateOf({ ...base, conjugate: "Alexa Fluor 488" })).toBe("Alexa Fluor 488");
    expect(conjugateOf(base)).toBeNull();
  });

  it("cites an entry the way a methods section does", () => {
    expect(citeIdentifier({ source: KindSource.AntibodyRegistry, accession: "AB_2534096" })).toBe("RRID:AB_2534096");
    expect(citeIdentifier({ source: KindSource.Uniprot, accession: "P11137" })).toBe("UniProt P11137");
  });
});

describe("reagentStory", () => {
  it("reads the IgG it bears as the species it was raised in", () => {
    const goat = { label: "Goat IgG" };
    const dye = { label: "Alexa Fluor 488" };
    const story = reagentStory({ binds: [{ label: "Chicken IgG" }], bears: [goat, dye] });
    expect(story.host).toEqual({ kind: goat, species: "Goat" });
    expect(story.carries).toEqual([dye]);
    expect(story.binds).toEqual([{ label: "Chicken IgG" }]);
    expect(reagentStory({ binds: [], bears: [dye] }).host).toBeNull();
  });

  it("reads the species out of a registry target", () => {
    expect(targetSpecies("Chicken IgY (H+L)")).toBe("Chicken");
    expect(targetSpecies("MAP2")).toBeNull();
  });
});
