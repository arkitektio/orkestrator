// @vitest-environment jsdom
// The graphql module SpecimenFilter pulls in reaches `window` at import time.
import { describe, expect, it } from "vitest";
import { type SpecimenPicks, specimenChips, specimenFilters, specimenSummary } from "./SpecimenFilter";

const none: SpecimenPicks = {
  kind: null,
  entity: null,
  protocol: null,
  applied: null,
  after: null,
  before: null,
  storage: null,
  shows: null,
  fluorophore: null,
};

describe("specimenFilters", () => {
  it("asks nothing when nothing is picked, so the list stays on arrayDatasets", () => {
    expect(specimenFilters(none)).toEqual({});
  });

  it("says the sentence: stained with what carries Alexa 488, before Friday, in the basement", () => {
    const friday = new Date("2026-10-16T00:00:00Z");
    expect(
      specimenFilters({ ...none, protocol: "7", applied: "488", before: friday, storage: "3" }),
    ).toEqual({
      about: {
        underwent: { protocol: "7", applied: { carries: "488" }, before: friday.toISOString() },
        storedIn: { storage: "3", deep: true },
      },
    });
  });

  it("asks a channel apart from the specimen, both kinds on one channel", () => {
    expect(specimenFilters({ ...none, shows: "map2", fluorophore: "488" })).toEqual({
      channel: { shows: "map2", fluorophore: "488" },
    });
  });

  it("asks what kind of specimen it is, counting what it is part of", () => {
    expect(specimenFilters({ ...none, kind: "slice", storage: "3" })).toEqual({
      about: { withinKinds: ["slice"], storedIn: { storage: "3", deep: true } },
    });
  });

  it("asks for one specimen and what is part of it, and says which one beside its kind", () => {
    expect(specimenFilters({ ...none, kind: "mouse", entity: "m2" })).toEqual({
      about: { withinKinds: ["mouse"], withinEntities: ["m2"] },
    });
    const name = (picks: SpecimenPicks) =>
      specimenChips(picks, { kind: "Mouse", entity: "M2" }).map((chip) => `${chip.prefix} ${chip.name}`);
    expect(name({ ...none, kind: "mouse", entity: "m2" })).toEqual(["from a Mouse", "namely M2"]);
    expect(name({ ...none, entity: "m2" })).toEqual(["from M2"]);
  });

  it("asks where it is without asking what it underwent", () => {
    expect(specimenFilters({ ...none, storage: "3" })).toEqual({
      about: { storedIn: { storage: "3", deep: true } },
    });
  });
});

describe("specimenChips", () => {
  const day = (date: Date) => date.toISOString().slice(0, 10);
  const friday = new Date("2026-10-16T00:00:00Z");
  const labels = { kind: "Mouse", protocol: "Staining", applied: "AF488", storage: "Basement › Freezer B2", shows: "MAP2", fluorophore: "AF488" };

  it("reads the picks as one sentence, in the popover's order", () => {
    const chips = specimenChips({ ...none, kind: "mouse", protocol: "7", applied: "488", before: friday, storage: "3" }, labels, day);
    expect(chips.map((chip) => `${chip.prefix} ${chip.name}`)).toEqual([
      "from a Mouse",
      "underwent Staining",
      "applied, carrying AF488",
      "treated before 2026-10-16",
      "now in Basement › Freezer B2",
    ]);
  });

  it("says a range as a range, and a fluorophore beside what a channel shows as on that channel", () => {
    const after = new Date("2026-10-01T00:00:00Z");
    const chips = specimenChips({ ...none, after, before: friday, shows: "map2", fluorophore: "488" }, labels, day);
    expect(chips.map((chip) => `${chip.prefix} ${chip.name}`)).toEqual([
      "treated 2026-10-01 – 2026-10-16",
      "a channel shows MAP2",
      "through AF488",
    ]);
    expect(specimenChips({ ...none, fluorophore: "488" }, labels, day)[0].prefix).toBe("a channel detects");
  });

  it("holds a place for a name still loading", () => {
    expect(specimenChips({ ...none, protocol: "7" }, {}, day)[0].name).toBe("…");
  });
});

describe("specimenSummary", () => {
  const chip = (name: string) => ({ key: "protocol" as const, prefix: "", name });

  it("names the first two picks and counts the rest", () => {
    expect(specimenSummary([])).toBe("Any specimen");
    expect(specimenSummary([chip("Staining")])).toBe("Staining");
    expect(specimenSummary([chip("Staining"), chip("AF488"), chip("Basement")])).toBe("Staining · AF488 +1");
  });
});
