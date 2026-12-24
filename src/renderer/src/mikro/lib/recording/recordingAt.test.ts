import { describe, expect, it } from "vitest";
import { KnownBy } from "@/mikro/api/graphql";
import { DWI, MPRAGE, STED } from "@/mikro/components/recorded/recorded.fixtures";
import {
  answerText,
  combinedText,
  lookupKey,
  recordingAt,
  saysMore,
  secondsText,
  type RecordedLike,
} from "./recordingAt";
import { block, hold, loop, of, ramp, read, recording } from "./testing";

/** Two lasers taking turns, a filter wheel and a camera per channel. */
const DATASET: RecordedLike = {
  axisNames: ["c", "z", "y", "x"],
  shape: [2, 3, 64, 64],
  recordedWith: {
    lightPath: {
      elements: [
        { id: "violet", kind: "LASER", label: "405 nm" },
        { id: "cyan", kind: "LASER", label: "488 nm" },
        {
          id: "wheel",
          kind: "CHANGER",
          label: "Filter wheel",
          slots: [
            { name: "1", holds: { id: "blue-filter", kind: "FILTER", label: "450/50" } },
            { name: "2", holds: { id: "green-filter", kind: "FILTER", label: "525/50" } },
          ],
        },
        { id: "left", kind: "CCD" },
        { id: "right", kind: "CCD" },
      ],
    },
  },
  recording: recording(
    hold(
      [
        of("FILTER", "blue-filter", { transmission: 0.9 }),
        of("FILTER", "green-filter", { transmission: 0.8 }),
      ],
      {},
      [
        loop(
          ["z"],
          [
            hold(
              [
                of("CHANGER", "wheel", { slot: "1" }),
                of("LASER", "violet", {
                  power: { ...ramp("z", "5 milliwatt", { stop: "40 milliwatt" }), knownBy: KnownBy.Set },
                }),
              ],
              {},
              [read("left", { into: { c: 0 }, duration: "10 millisecond" })],
            ),
            hold(
              [
                of("CHANGER", "wheel", { slot: "2" }),
                of("LASER", "cyan", {
                  power: { __typename: "LookupValue", dataset: "7", axes: ["y", "x"], unit: "milliwatt", low: 1, high: 9 },
                }),
              ],
              { at: "100 millisecond" },
              [read("right", { into: { c: 1 }, duration: "20 millisecond" })],
            ),
          ],
          { how: "IN_TURN", every: "250 millisecond" },
        ),
      ],
    ),
    { startedAt: "2026-12-01T10:00:00+00:00", stated: [["FIELD_WIDTH", null, "200 micrometer"]] },
  ),
};

const lines = (position: Record<string, number>, held?: Parameters<typeof recordingAt>[2]) =>
  recordingAt(DATASET, position, held).flatMap((one) =>
    one.parts.map(
      (part) => `${part.name}: ${part.settings.map((said) => `${said.name} ${answerText(said)}`).join(", ")}`,
    ),
  );

describe("recordingAt", () => {
  it("puts one place back together, leaving out what the light did not meet", () => {
    const at = { c: 0, z: 2, y: 5, x: 6 };
    const [reading, ...others] = recordingAt(DATASET, at);
    expect(others).toEqual([]);
    expect(reading.recordedBy).toBe("left");
    expect(reading.start?.toISOString()).toBe("2026-12-01T10:00:00.500Z");
    expect(lines(at)).toEqual(["405 nm: power 40 mW", "Filter wheel: slot 1", "450/50: transmission 90 %"]);
    expect(reading.unused.sort()).toEqual(["488 nm", "right"]);
    expect(reading.stated.map(answerText)).toEqual(["200 µm"]);
    expect(reading.pending).toEqual([]);
  });

  it("counts a channel's turn into when it was", () => {
    const [reading] = recordingAt(DATASET, { c: 1, z: 1, y: 0, x: 0 });
    expect(reading.start?.toISOString()).toBe("2026-12-01T10:00:00.350Z");
  });

  it("reads a number held in an array once it is there, and says when it cannot", () => {
    const at = { c: 1, z: 0, y: 5, x: 6 };
    const [lookup] = recordingAt(DATASET, at)[0].pending;
    expect(lookup).toEqual({ dataset: "7", at: { y: 5, x: 6 }, unit: "milliwatt" });
    const power = (held?: number | null | "failed") =>
      lines(at, held === undefined ? undefined : new Map([[lookupKey(lookup), held]]))[0];
    expect(power()).toBe("488 nm: power …");
    expect(power(3.25)).toBe("488 nm: power 3.25 mW");
    expect(power(null)).toBe("488 nm: power not known");
    expect(power("failed")).toBe("488 nm: power could not be read");
  });

  it("names the axis a place leaves open", () => {
    const [reading] = recordingAt(DATASET, { c: 0 });
    expect(reading.start).toBeNull();
    expect(lines({ c: 0 })[0]).toBe("405 nm: power varies along z");
  });

  it("is a reading for each detector that made the data", () => {
    const both = recording(block("TOGETHER", [read("left", { gives: ["c", "z", "y", "x"] }), read("right", { gives: ["c", "z", "y", "x"] })]));
    const readings = recordingAt({ ...DATASET, recording: both }, { c: 0 });
    expect(readings.map((one) => one.recordedBy)).toEqual(["left", "right"]);
  });

  it("says what became of the reads of one place, and counts those nobody said that of", () => {
    const pixel = [read("left", { gives: ["c", "z", "y", "x"] })];
    const at = (combined: "MEAN" | undefined) => {
      const line = loop([], [loop([], pixel, { times: 2, combined: "SUM" })], { times: 8, combined });
      return recordingAt({ ...DATASET, recording: recording(line) }, { c: 0 })[0];
    };
    expect([at("MEAN").repeats, combinedText(at("MEAN").combined)]).toEqual([1, "2 added up, 8 averaged"]);
    expect([at(undefined).repeats, combinedText(at(undefined).combined)]).toEqual([8, "2 added up"]);
  });

  it("says that two detectors were added up, of each of them", () => {
    const gives = ["c", "z", "y", "x"];
    const both = block("TOGETHER", [read("left", { gives }), read("right", { gives })], undefined, "SUM");
    const readings = recordingAt({ ...DATASET, recording: recording(both) }, { c: 0 });
    expect(readings.map((one) => combinedText(one.combined))).toEqual(["2 added up", "2 added up"]);
  });

  it("is one bare reading where nobody said what was read", () => {
    const [bare, ...others] = recordingAt({ ...DATASET, recording: null }, { c: 0 });
    expect([bare.readout, others]).toEqual([null, []]);
  });
});

describe("what was not used", () => {
  it("is no coil that the step was heard with, and nothing where nobody named one", () => {
    const [mprage] = recordingAt(MPRAGE, {});
    expect([mprage.recordedBy, mprage.unused]).toEqual(["Head 64", []]);
    expect(recordingAt(DWI, { t: 0 })[0].unused).toEqual([]);
  });

  it("does not name what had its turn before", () => {
    const [sted] = recordingAt(STED, { y: 0, x: 0 });
    expect(sted.parts.map((part) => [part.id, part.relation])).toContainEqual(["bleach", "BEFORE"]);
    expect(sted.unused).toEqual([]);
  });
});

describe("saysMore", () => {
  it("tells that a newer server said something", () => {
    expect(saysMore(DATASET)).toBe(false);
    const { recording: said } = DATASET;
    const newer = { ...said!, blocks: [...said!.blocks, { __typename: "RecordedWhirl", index: 99, parent: 0, where: [] }] };
    expect(saysMore({ ...DATASET, recording: newer })).toBe(true);
  });
});

describe("secondsText", () => {
  it("is in the unit a time is said in", () => {
    expect([0, 90, 0.0025, 1e-3, 6e-10, 2e-13, -0.9].map(secondsText)).toEqual([
      "0 s",
      "90 s",
      "2.5 ms",
      "1 ms",
      "600 ps",
      "200 fs",
      "-900 ms",
    ]);
  });
});
