// @vitest-environment jsdom
// The graphql module SampleFilter pulls in reaches `window` at import time.
import { describe, expect, it } from "vitest";
import { type SamplePicks, sampleChips, sampleFilters, sampleSummary } from "./SampleFilter";

const none: SamplePicks = {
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

describe("sampleFilters", () => {
  it("asks nothing when nothing is picked, so the list stays on arrayDatasets", () => {
    expect(sampleFilters(none)).toEqual({});
  });

  it("says the sentence: stained with what carries Alexa 488, before Friday, in the basement", () => {
    const friday = new Date("2026-10-16T00:00:00Z");
    expect(
      sampleFilters({ ...none, protocol: "7", applied: "488", before: friday, storage: "3" }),
    ).toEqual({
      about: {
        underwent: { protocol: "7", applied: { carries: "488" }, before: friday.toISOString() },
        storedIn: { storage: "3", deep: true },
      },
    });
  });

  it("asks a channel apart from the sample, both kinds on one channel", () => {
    expect(sampleFilters({ ...none, shows: "map2", fluorophore: "488" })).toEqual({
      channel: { shows: "map2", fluorophore: "488" },
    });
  });

  it("asks what kind of sample it is, counting what it is part of", () => {
    expect(sampleFilters({ ...none, kind: "slice", storage: "3" })).toEqual({
      about: { withinKinds: ["slice"], storedIn: { storage: "3", deep: true } },
    });
  });

  it("asks for one sample and what is part of it, and says which one beside its kind", () => {
    expect(sampleFilters({ ...none, kind: "mouse", entity: "m2" })).toEqual({
      about: { withinKinds: ["mouse"], withinEntities: ["m2"] },
    });
    const name = (picks: SamplePicks) =>
      sampleChips(picks, { kind: "Mouse", entity: "M2" }).map((chip) => `${chip.prefix} ${chip.name}`);
    expect(name({ ...none, kind: "mouse", entity: "m2" })).toEqual(["from a Mouse", "namely M2"]);
    expect(name({ ...none, entity: "m2" })).toEqual(["from M2"]);
  });

  it("asks where it is without asking what it underwent", () => {
    expect(sampleFilters({ ...none, storage: "3" })).toEqual({
      about: { storedIn: { storage: "3", deep: true } },
    });
  });
});

describe("sampleChips", () => {
  const day = (date: Date) => date.toISOString().slice(0, 10);
  const friday = new Date("2026-10-16T00:00:00Z");
  const labels = { kind: "Mouse", protocol: "Staining", applied: "AF488", storage: "Basement › Freezer B2", shows: "MAP2", fluorophore: "AF488" };

  it("reads the picks as one sentence, in the popover's order", () => {
    const chips = sampleChips({ ...none, kind: "mouse", protocol: "7", applied: "488", before: friday, storage: "3" }, labels, day);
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
    const chips = sampleChips({ ...none, after, before: friday, shows: "map2", fluorophore: "488" }, labels, day);
    expect(chips.map((chip) => `${chip.prefix} ${chip.name}`)).toEqual([
      "treated 2026-10-01 – 2026-10-16",
      "a channel shows MAP2",
      "through AF488",
    ]);
    expect(sampleChips({ ...none, fluorophore: "488" }, labels, day)[0].prefix).toBe("a channel detects");
  });

  it("holds a place for a name still loading", () => {
    expect(sampleChips({ ...none, protocol: "7" }, {}, day)[0].name).toBe("…");
  });
});

describe("sampleSummary", () => {
  const chip = (name: string) => ({ key: "protocol" as const, prefix: "", name });

  it("names the first two picks and counts the rest", () => {
    expect(sampleSummary([])).toBe("Any sample");
    expect(sampleSummary([chip("Staining")])).toBe("Staining");
    expect(sampleSummary([chip("Staining"), chip("AF488"), chip("Basement")])).toBe("Staining · AF488 +1");
  });
});
