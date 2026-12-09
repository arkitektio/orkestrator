// @vitest-environment jsdom
// The graphql module SampleFilter pulls in reaches `window` at import time.
import { describe, expect, it } from "vitest";
import { type SamplePicks, sampleFilters } from "./SampleFilter";

const none: SamplePicks = {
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

  it("asks where it is without asking what it underwent", () => {
    expect(sampleFilters({ ...none, storage: "3" })).toEqual({
      about: { storedIn: { storage: "3", deep: true } },
    });
  });
});
