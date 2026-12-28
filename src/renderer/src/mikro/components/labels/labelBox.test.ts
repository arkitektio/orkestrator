import { describe, expect, it } from "vitest";
import { boxColumns, labelBoxSql, labelTarget, rowToBox } from "./labelBox";

const columns = [
  { name: "label", role: "COORDINATE", axisType: "INDEX" },
  { name: "t_min", role: "BOUND", bounds: { axis: "t", side: "MIN" } },
  { name: "t_max", role: "BOUND", bounds: { axis: "t", side: "MAX" } },
  { name: "y_min", role: "BOUND", bounds: { axis: "y", side: "MIN" } },
  { name: "y_max", role: "BOUND", bounds: { axis: "y", side: "MAX" } },
  { name: "x_min", role: "BOUND", bounds: { axis: "x", side: "MIN" } },
  { name: "x_max", role: "BOUND", bounds: { axis: "x", side: "MAX" } },
];

const layer = {
  xAxis: "x",
  yAxis: "y",
  zAxis: null,
  tAxis: "t",
  // 0.5 µm pixels, shifted by (10, 20).
  affineMatrix: [
    [0.5, 0, 0, 10],
    [0, 0.5, 0, 20],
    [0, 0, 1, 0],
    [0, 0, 0, 1],
  ],
  lens: { axisNames: ["t", "y", "x"], shape: [4, 64, 64], dataset: { shape: [4, 64, 64] } },
};

describe("label boxes", () => {
  it("pairs the BOUND columns per axis under the row key", () => {
    const { key, axes } = boxColumns(columns);
    expect(key).toBe("label");
    expect(axes.map((a) => a.axis)).toEqual(["t", "y", "x"]);
    expect(labelBoxSql(columns, "s3://b'x", { label: 3 })).toContain(`WHERE "label" = 3`);
    expect(labelBoxSql(columns, "u", { limit: 5 })).toContain(`ORDER BY "label" LIMIT 5`);
    expect(labelBoxSql(columns, "u", { label: 1.5 })).toBeNull();
  });

  it("lands the half-open voxel box on the layer's lattice corners, time as a dim", () => {
    const box = rowToBox({ label: 3n, t__min: 1n, t__max: 3n, y__min: 2, y__max: 4, x__min: 5, x__max: 7 });
    const { world, dims } = labelTarget(box, layer);
    expect([world.min.x, world.max.x]).toEqual([12.5, 13.5]);
    expect([world.min.y, world.max.y]).toEqual([21, 22]);
    expect(dims).toEqual({ t: 1 });
  });
});
