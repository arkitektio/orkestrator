import { describe, expect, it } from "vitest";
import { FactKind } from "@/mikro/api/graphql";
import type { PositionReading } from "@/mikro/lib/facts/factsAt";
import type { LayerCoverage } from "./anchorVisibility";
import { factPositions, groupFacts } from "./factPositions";

const coverage: LayerCoverage = {
  axisNames: ["c", "z", "y", "x"],
  whole: new Set(),
  fixed: { z: 2, y: 5, x: 6 },
  intensityAxis: "c",
  intensityIndices: new Set([1, 0]),
};

const reading = (label: string | null, parts: Record<string, number>): PositionReading => ({
  label,
  acquired: null,
  parts: Object.entries(parts).map(([id, number]) => ({
    id,
    kind: FactKind.Laser,
    name: id,
    settings: [
      {
        name: "power",
        answer: { scalar: { number, unit: "milliwatt" }, needs: [], lookup: null, knownBy: null },
      },
    ],
  })),
  unused: [],
  pending: [],
});

const shape = (groups: ReturnType<typeof groupFacts<string>>) =>
  groups.map((group) => ({
    readings: group.readings,
    channels: group.channels.map((channel) => channel.label ?? channel.index),
    parts: group.parts.map((part) => part.id),
  }));

describe("factPositions", () => {
  it("is a place per visible channel, or one where there are none", () => {
    expect(factPositions(coverage, "live").map((one) => one.at)).toEqual([
      { c: 0, z: 2, y: 5, x: 6 },
      { c: 1, z: 2, y: 5, x: 6 },
    ]);
    expect(factPositions({ ...coverage, intensityAxis: null }, "live")).toEqual([
      { reading: "live", channel: null, at: { z: 2, y: 5, x: 6 } },
    ]);
  });
});

describe("groupFacts", () => {
  it("says what every channel shares once, then what is one channel's own", () => {
    const groups = groupFacts(factPositions(coverage, "live"), [
      reading("DAPI", { stage: 1, violet: 5 }),
      reading("GFP", { stage: 1, cyan: 7 }),
    ]);
    expect(shape(groups)).toEqual([
      { readings: ["live"], channels: [], parts: ["stage"] },
      { readings: ["live"], channels: ["DAPI"], parts: ["violet"] },
      { readings: ["live"], channels: ["GFP"], parts: ["cyan"] },
    ]);
  });

  it("keeps two points apart only where they differ", () => {
    const positions = [
      { reading: "1", channel: 0, at: {} },
      { reading: "2", channel: 0, at: {} },
    ];
    const groups = groupFacts(positions, [
      reading("DAPI", { violet: 5, cyan: 1 }),
      reading("DAPI", { violet: 6, cyan: 1 }),
    ]);
    expect(shape(groups)).toEqual([
      { readings: ["1", "2"], channels: ["DAPI"], parts: ["cyan"] },
      { readings: ["1"], channels: ["DAPI"], parts: ["violet"] },
      { readings: ["2"], channels: ["DAPI"], parts: ["violet"] },
    ]);
  });

  it("never captions a pairing that does not hold", () => {
    // The same in channel 0 of one point and channel 1 of the other.
    const positions = ["1", "2"].flatMap((one) =>
      [0, 1].map((channel) => ({ reading: one, channel, at: {} })),
    );
    const groups = groupFacts(positions, [
      reading(null, { violet: 5 }),
      reading(null, {}),
      reading(null, {}),
      reading(null, { violet: 5 }),
    ]);
    expect(shape(groups)).toEqual([
      { readings: ["1"], channels: [0], parts: ["violet"] },
      { readings: ["2"], channels: [1], parts: ["violet"] },
    ]);
  });
});
