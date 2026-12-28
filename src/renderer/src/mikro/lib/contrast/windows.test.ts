import { describe, expect, it } from "vitest";
import { defaultWindow } from "./windows";

type Anchor = Parameters<typeof defaultWindow>[0][number];
const anchor = (more: object, coordinates: object = {}) => ({ coordinates, ...more }) as Anchor;
const spread = { valueHistogram: { p1: 3, p99: 900 } };
const weighted = (weighting: string | null) => ({ contrast: { weighting, suppressed: [] } });

describe("defaultWindow", () => {
  it("reads Hounsfield units as soft tissue", () => {
    expect(defaultWindow([anchor({ meaning: { quantity: "ATTENUATION", unit: "HU" }, ...spread })], [])).toEqual({ min: -160, max: 240 });
  });
  it("goes by the values' spread for an MR image, and a CT that is in no unit", () => {
    expect(defaultWindow([anchor({ ...weighted("T1"), ...spread })], [])).toEqual({ min: 3, max: 900 });
    expect(defaultWindow([anchor({ ...weighted("ATTENUATION"), ...spread })], [])).toEqual({ min: 3, max: 900 });
    expect(defaultWindow([anchor(weighted("T1"))], [])).toBeNull();
  });
  it("leaves alone a phase, and what is neither CT nor MR", () => {
    expect(defaultWindow([anchor({ ...weighted("T2_STAR"), ...spread, meaning: { quantity: "PHASE", unit: "rad" } })], [])).toBeNull();
    expect(defaultWindow([anchor(spread)], [])).toBeNull();
  });
  it("takes the picked channel's own", () => {
    const anchors = [anchor(weighted("T1")), anchor(spread, { c: 0 }), anchor({ valueHistogram: { p1: 1, p99: 2 } }, { c: 1 })];
    expect(defaultWindow(anchors, [{ axis: "c", value: 1 }])).toEqual({ min: 1, max: 2 });
  });
});
