import { describe, expect, it } from "vitest";
import { DescriptorOperator, FeatureCardinality, type KindFeatureFragment } from "../../api/graphql";
import { featureLabel, featureTag, fits, linkablesOf, offeredFeatures, placeOf, presetsOf } from "./features";

const feature = (key: string, linkables: KindFeatureFragment["linkables"] = []): KindFeatureFragment => ({
  __typename: "KindFeature",
  key,
  label: null,
  description: null,
  cardinality: FeatureCardinality.Many,
  parent: key.includes(".") ? key.slice(0, key.lastIndexOf(".")) : null,
  general: key === "general",
  linkables,
});

const pointOnly = feature("ais.start", [
  {
    __typename: "FeatureLinkable",
    identifier: "@mikro/annotation",
    requires: [{ __typename: "FeatureRequirement", key: "@mikro/annotation_kind", operator: DescriptorOperator.In, value: ["POINT"] }],
  },
]);

describe("features", () => {
  it("lets a point be a point-only feature and keeps a polygon out", () => {
    expect(fits(pointOnly, placeOf({ kind: "annotation", id: "1" }, "POINT"))).toBe(true);
    expect(fits(pointOnly, placeOf({ kind: "annotation", id: "1" }, "POLYGON"))).toBe(false);
    expect(fits(pointOnly, placeOf({ kind: "dataset", id: "1" }))).toBe(false);
  });

  it("takes anything when a feature declares no linkables", () => {
    expect(fits(feature("general"), placeOf({ kind: "scalar", id: "1" }))).toBe(true);
  });

  it("offers every feature for data about one, only the fitting ones for a place that is one", () => {
    const all = [feature("general"), feature("soma"), pointOnly];
    const trace = placeOf({ kind: "dataset", id: "1" });
    expect(offeredFeatures(all, trace, false).map((f) => f.key)).toEqual(["general", "soma", "ais.start"]);
    expect(offeredFeatures(all, trace, true).map((f) => f.key)).toEqual(["general", "soma"]);
  });

  it("names a feature by its label, else its path", () => {
    expect(featureLabel(pointOnly)).toBe("ais › start");
    expect(featureLabel(feature("general"))).toBe("General");
    expect(featureTag("general")).toBeNull();
    expect(featureTag("ais.start")).toBe("ais › start");
  });

  it("reads presets back from the linkables it writes, and keeps what no preset says", () => {
    const written = linkablesOf(["point", "region", "mask"], ["@elektro/trace"], [
      { identifier: "@mikro/arraydataset", requires: [{ key: "@mikro/n_channels", operator: DescriptorOperator.Gte, value: 2 }] },
    ]);
    const read = presetsOf(
      written.map((l) => ({
        __typename: "FeatureLinkable" as const,
        identifier: l.identifier,
        requires: (l.requires ?? []).map((r) => ({ __typename: "FeatureRequirement" as const, ...r })),
      })),
    );
    expect(read.presets.sort()).toEqual(["mask", "point", "region"]);
    expect(read.identifiers).toEqual(["@elektro/trace"]);
    expect(read.kept).toHaveLength(1);
    expect(linkablesOf([], [])).toEqual([]);
  });
});
