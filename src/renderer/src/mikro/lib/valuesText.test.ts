import { describe, expect, it } from "vitest";
import { valuesText } from "./valuesText";

const of = (quantity: string, unit: string | null, coordinates: object) => ({ coordinates, meaning: { quantity, unit } });
const MAPS = [of("DISTANCE", "µm", { c: 0 }), of("FIELD_MAP", null, { c: 1 }), { coordinates: { c: 2 }, meaning: null }];

describe("what values are of", () => {
  it("is said for the channel that is picked", () => {
    expect(valuesText(MAPS, [{ axis: "c", value: 0 }])).toBe("Distance, µm");
    expect(valuesText(MAPS, [{ axis: "c", value: 1 }])).toBe("Field map");
    expect(valuesText(MAPS, [{ axis: "c", value: 2 }])).toBeNull();
  });
  it("is not said of all channels when it is of one", () => {
    expect(valuesText(MAPS, [])).toBeNull();
  });
  it("holds for each channel when it is said of all, unless one says otherwise", () => {
    const anchors = [of("PHASE", "rad", {}), of("MAGNITUDE", null, { c: 1 })];
    expect(valuesText(anchors, [{ axis: "c", value: 0 }])).toBe("Phase, rad");
    expect(valuesText(anchors, [{ axis: "c", value: 1 }])).toBe("Magnitude");
  });
});
