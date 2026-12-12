import { describe, expect, it } from "vitest";
import { AxisType } from "../../api/graphql";
import { axisConstraints, decodeShape, encodeShape, schematicOf, setRule, shapeLabel, shapeSentence, SHAPE_PRESETS, type AxisShape } from "./axisShape";

const big2d: AxisShape = [
  { type: AxisType.Space, count: { op: "gte", n: 2 }, minSize: 512 },
  { type: AxisType.Time, count: { op: "none" } },
];

describe("axis shape", () => {
  it("asks the server one constraint per type", () => {
    expect(axisConstraints(big2d)).toEqual([
      { type: AxisType.Space, count: { gte: 2 }, size: { gte: 512 } },
      { type: AxisType.Time, count: { exact: 0 } },
    ]);
    expect(axisConstraints([{ type: AxisType.Channel, count: { op: "exact", n: 1 } }])).toEqual([{ type: AxisType.Channel, count: { exact: 1 } }]);
  });

  it("round-trips through the URL, and drops what does not parse", () => {
    expect(encodeShape(big2d)).toBe("SPACE:2+:512,TIME:0");
    expect(decodeShape("SPACE:2+:512,TIME:0")).toEqual(big2d);
    expect(decodeShape("SPACE:3,NOPE:1,TIME:x,SPACE:2+")).toEqual([{ type: AxisType.Space, count: { op: "exact", n: 3 } }]);
    expect(decodeShape(null)).toEqual([]);
  });

  it("says the shape in words and on the pill", () => {
    expect(shapeSentence(big2d)).toBe("at least 2 spatial axes of 512 or more, no time axes");
    expect(shapeLabel(big2d)).toBe("2+ space ≥512 · no time");
    expect(shapeLabel([])).toBe("Any shape");
  });

  it("keeps one rule per type, in reading order", () => {
    const shape = setRule(setRule([], AxisType.Time, { count: { op: "none" } }), AxisType.Space, { count: { op: "exact", n: 3 } });
    expect(shape.map((rule) => rule.type)).toEqual([AxisType.Space, AxisType.Time]);
    expect(setRule(shape, AxisType.Time, null).map((rule) => rule.type)).toEqual([AxisType.Space]);
  });

  it("draws a block for a z-stack, layers for channels, frames for time", () => {
    const zstack = SHAPE_PRESETS.find((preset) => preset.key === "zstack")!.shape;
    expect(schematicOf(zstack)).toMatchObject({ space: 3, spaceOpen: false, channels: 0, frames: 0 });
    const multi = SHAPE_PRESETS.find((preset) => preset.key === "multichannel")!.shape;
    expect(schematicOf(multi)).toMatchObject({ space: 2, channels: 2 });
    expect(schematicOf(big2d)).toMatchObject({ spaceSize: 512, none: [AxisType.Time] });
    expect(schematicOf([])).toMatchObject({ spaceOpen: true });
  });
});
