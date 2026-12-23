import { describe, expect, it } from "vitest";
import { FactKind, KnownBy } from "@/mikro/api/graphql";
import type { FactValueLike } from "./factValue";
import { answerText, factsAt, lookupKey, type FactsLike } from "./factsAt";

const quantity = (said: string): FactValueLike => ({ __typename: "ConstantValue", quantity: said });
const perChannel = (values: Partial<FactValueLike>): FactValueLike => ({
  __typename: "ListValue",
  axes: ["c"],
  ...values,
});
const fact = (
  kind: FactKind,
  part: string | null,
  settings: Record<string, FactValueLike>,
): FactsLike["facts"][number] => ({
  kind,
  part,
  settings: Object.entries(settings).map(([name, value]) => ({ name, value })),
});

/** Two lasers taking turns, a filter wheel and a camera per channel. */
const DATASET: FactsLike = {
  axisNames: ["c", "z", "y", "x"],
  shape: [2, 3, 64, 64],
  facts: [
    fact(FactKind.Label, null, { value: perChannel({ texts: ["DAPI", "GFP"] }) }),
    fact(FactKind.Acquired, null, {
      start: { __typename: "ConstantValue", text: "2026-12-01T10:00:00+00:00" },
      delay: { __typename: "LinearValue", axis: "z", start: "0 second", step: "250 millisecond" },
      lasting: quantity("50 millisecond"),
    }),
    fact(FactKind.RecordedBy, null, { value: perChannel({ texts: ["left", "right"] }) }),
    fact(FactKind.Ccd, "left", { exposure: quantity("10 millisecond") }),
    fact(FactKind.Ccd, "right", { exposure: quantity("20 millisecond") }),
    fact(FactKind.Filter, "blue-filter", { transmission: { __typename: "ConstantValue", number: 0.9 } }),
    fact(FactKind.Filter, "green-filter", { transmission: { __typename: "ConstantValue", number: 0.8 } }),
    fact(FactKind.Changer, "wheel", { slot: perChannel({ texts: ["1", "2"] }) }),
    fact(FactKind.Laser, "violet", {
      on: perChannel({ flags: [true, false] }),
      power: { __typename: "LinearValue", axis: "z", start: "5 milliwatt", stop: "40 milliwatt", knownBy: KnownBy.Set },
    }),
    fact(FactKind.Laser, "cyan", {
      on: perChannel({ flags: [false, true] }),
      power: { __typename: "LookupValue", dataset: "7", axes: ["y", "x"], unit: "milliwatt", low: 1, high: 9 },
    }),
  ],
  recording: {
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
};

const lines = (position: Record<string, number>, held?: Parameters<typeof factsAt>[2]) =>
  factsAt(DATASET, position, held).parts.map(
    (part) => `${part.name}: ${part.settings.map((one) => `${one.name} ${answerText(one)}`).join(", ")}`,
  );

describe("factsAt", () => {
  it("puts one place back together, leaving out what the light did not meet", () => {
    const reading = factsAt(DATASET, { c: 0, z: 2, y: 5, x: 6 });
    expect(reading.label).toBe("DAPI");
    expect(reading.acquired?.start?.toISOString()).toBe("2026-12-01T10:00:00.500Z");
    expect(lines({ c: 0, z: 2, y: 5, x: 6 })).toEqual([
      "405 nm: on on, power 40 mW",
      "Filter wheel: slot 1",
      "450/50: transmission 90 %",
      "left: exposure 10 ms",
    ]);
    expect(reading.unused).toEqual(["right", "488 nm"]);
    expect(reading.pending).toEqual([]);
  });

  it("reads a number held in an array once it is there, and says when it cannot", () => {
    const at = { c: 1, z: 0, y: 5, x: 6 };
    const [lookup] = factsAt(DATASET, at).pending;
    expect(lookup).toEqual({ dataset: "7", at: { y: 5, x: 6 }, unit: "milliwatt" });
    const power = (held?: number | null | "failed") =>
      lines(at, held === undefined ? undefined : new Map([[lookupKey(lookup), held]]))[0];
    expect(power()).toBe("488 nm: on on, power …");
    expect(power(3.25)).toBe("488 nm: on on, power 3.25 mW");
    expect(power(null)).toBe("488 nm: on on, power not known");
    expect(power("failed")).toBe("488 nm: on on, power could not be read");
  });

  it("names the axis a place leaves open", () => {
    const reading = factsAt(DATASET, { c: 0 });
    expect(reading.acquired?.start).toBeNull();
    expect(reading.acquired?.delay?.needs).toEqual(["z"]);
    expect(lines({ c: 0 })[0]).toBe("405 nm: on on, power varies along z");
  });
});
