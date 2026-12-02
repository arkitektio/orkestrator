import { describe, expect, it } from "vitest";

import { AxisType, type VideoFormatFragment } from "@/lovekit/api/graphql";

import { pixelGridOf } from "./LovekitVideo";

const format = (shape: number[] | null): VideoFormatFragment => ({
  shape,
  reference: "stage",
  axes: [
    { name: "y", type: AxisType.Space },
    { name: "x", type: AxisType.Space },
    { name: "c", type: AxisType.Channel },
  ],
  calibration: [
    { axis: "y", unit: "µm", scale: 0.5, offset: 10 },
    { axis: "x", unit: "µm", scale: 0.25, offset: 20 },
  ],
});

describe("pixelGridOf", () => {
  it("reads the published frame size off the shape, at the row and column axes", () => {
    const grid = pixelGridOf(format([480, 640, 3]));
    expect(grid?.published).toEqual({ width: 640, height: 480 });
    expect(grid?.row).toEqual({ scale: 0.5, offset: 10 });
    expect(grid?.column).toEqual({ scale: 0.25, offset: 20 });
  });

  it("has no published size when the format leaves the shape out", () => {
    expect(pixelGridOf(format(null))?.published).toBeNull();
  });
});
