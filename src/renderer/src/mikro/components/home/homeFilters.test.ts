import { describe, expect, it, vi } from "vitest";

// The filter row's module pulls in UI and the generated client; the mapping
// under test needs neither.
vi.mock("@/core/connection/useSelf", () => ({ useSelf: () => ({ userId: null }) }));
vi.mock("@/core/smart/display/StructureDisplay", () => ({ StructureDisplay: () => null }));
vi.mock("../../api/graphql", async (original) => ({ ...(await original<object>()), useHomeFilterOptionsQuery: () => ({}) }));
vi.mock("../../specs", () => ({ ADATASET_SPECS: [{ slug: "image" }], ADATASET_SPEC_BY_SLUG: {} }));
vi.mock("../filter/SpecimenFilter", () => ({ useSpecimenFilter: () => ({}) }));
vi.mock("../filter/DerivedFilter", () => ({ useDerivedFilter: () => ({}) }));
vi.mock("../filter/RecordedFilter", () => ({ useRecordedFilter: () => ({}) }));

import { AxisType, InstrumentElementKind } from "../../api/graphql";
import { homeRootFilter } from "./HomeFilters";

const from = new Date("2026-10-01T00:00:00.000Z");
const to = new Date("2026-10-22T00:00:00.000Z");

describe("homeRootFilter", () => {
  it("asks nothing for an untouched row", () => {
    expect(homeRootFilter({ search: "", user: null, collaboration: null, axis: "acquired", from: null, to: null, specs: [] })).toEqual({});
  });

  it("sends the shape as axis constraints, and nothing for any shape", () => {
    const base = { search: "", user: null, collaboration: null, axis: "acquired" as const, from: null, to: null, specs: [] };
    expect(homeRootFilter({ ...base, shape: [] })).toEqual({});
    expect(
      homeRootFilter({ ...base, shape: [{ type: AxisType.Space, count: { op: "gte", n: 2 }, minSize: 512 }, { type: AxisType.Time, count: { op: "none" } }] }),
    ).toEqual({ axes: [{ type: AxisType.Space, count: { gte: 2 }, size: { gte: 512 } }, { type: AxisType.Time, count: { exact: 0 } }] });
  });

  it("sends how it was recorded beside the rest", () => {
    const read = { parts: [{ kind: InstrumentElementKind.Laser }] };
    const base = { search: "", user: null, collaboration: null, axis: "acquired" as const, from: null, to: null, specs: [], app: "openuc" };
    expect(homeRootFilter(base, {}, undefined, read)).toEqual({ app: "openuc", read });
  });

  it("sends the app it was made with, by identifier", () => {
    expect(
      homeRootFilter({ search: "", user: null, collaboration: null, axis: "acquired", from: null, to: null, specs: [], app: "openuc" }),
    ).toEqual({ app: "openuc" });
  });

  it("sends the creator and collaboration as given", () => {
    expect(homeRootFilter({ search: "", user: "42", collaboration: "7", axis: "acquired", from: null, to: null, specs: [] })).toEqual({
      owner: "42",
      collaboration: "7",
    });
  });

  it("reads the range as acquisition time on the acquired axis", () => {
    expect(homeRootFilter({ search: "", user: null, collaboration: null, axis: "acquired", from, to, specs: [] })).toEqual({
      acquiredAfter: from.toISOString(),
      acquiredBefore: to.toISOString(),
    });
  });

  it("reads the range as creation time on the created axis, never both", () => {
    expect(homeRootFilter({ search: "", user: null, collaboration: null, axis: "created", from, to: null, specs: [] })).toEqual({
      createdAfter: from.toISOString(),
    });
  });

  it("sends the specs, every one of them", () => {
    expect(
      homeRootFilter({ search: "", user: null, collaboration: null, axis: "acquired", from: null, to: null, specs: ["VOLUME", "TIMESERIES"] as never }),
    ).toEqual({ spec: ["VOLUME", "TIMESERIES"] });
  });

  it("sends the search trimmed, and nothing for blank text", () => {
    const base = { user: null, collaboration: null, axis: "acquired" as const, from: null, to: null, specs: [] };
    expect(homeRootFilter({ ...base, search: "  scan  " })).toEqual({ search: "scan" });
    expect(homeRootFilter({ ...base, search: "   " })).toEqual({});
  });

  it("asks what the data is about beside the row, and nothing for an untouched specimen", () => {
    const base = { search: "", user: null, collaboration: null, axis: "acquired" as const, from: null, to: null, specs: [] };
    const about = { storedIn: { storage: "3", deep: true } };
    const channel = { shows: "map2" };
    expect(homeRootFilter({ ...base, specs: ["VOLUME"] as never }, { about, channel })).toEqual({
      spec: ["VOLUME"],
      about,
      channel,
    });
    expect(homeRootFilter(base, {})).toEqual({});
  });

  it("asks for what was derived along the path, and nothing for no steps", () => {
    const base = { search: "", user: null, collaboration: null, axis: "created" as const, from: null, to: null, specs: [] };
    const derived = [{ app: null, action: "sha-seg", kinds: null, direct: false }];
    expect(homeRootFilter({ ...base, app: "openuc" }, {}, derived)).toEqual({ app: "openuc", derived });
    expect(homeRootFilter(base, {}, [])).toEqual({});
    expect(homeRootFilter(base, {}, undefined)).toEqual({});
  });
});
