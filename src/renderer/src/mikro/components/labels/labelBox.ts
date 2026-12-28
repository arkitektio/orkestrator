import * as THREE from "three";
import { layerGridShape, type VoxelBoxLayer } from "../scene/platform/coords/layerVoxelBox";
import { affineToMatrix4 } from "../scene/platform/coords/worldTransform";

/** What a BOXED table's columns say, as the fragment selects them. */
export type BoxColumn = {
  name: string;
  role: string;
  axisType?: string | null;
  bounds?: { axis: string; side: string } | null;
};

/** `{axis: [min, max)}` in the keying mask's level-0 voxels. */
export type LabelBox = Record<string, [number, number]>;

const SQL_IDENTIFIER = (name: string) => `"${name.replaceAll('"', '""')}"`;

/** The row key (the one INDEX coordinate, else the ID column) and each axis' MIN/MAX columns. */
export const boxColumns = (columns: readonly BoxColumn[]) => {
  const coordinates = columns.filter((c) => c.role === "COORDINATE");
  const key =
    coordinates.length === 1 && coordinates[0].axisType === "INDEX"
      ? coordinates[0].name
      : columns.find((c) => c.role === "ID")?.name;
  const sides: Record<string, { MIN?: string; MAX?: string }> = {};
  for (const column of columns) {
    if (column.role !== "BOUND" || !column.bounds) continue;
    (sides[column.bounds.axis] ??= {})[column.bounds.side as "MIN" | "MAX"] = column.name;
  }
  const axes = Object.entries(sides).flatMap(([axis, s]) =>
    s.MIN && s.MAX ? [{ axis, min: s.MIN, max: s.MAX }] : [],
  );
  return { key, axes };
};

/**
 * Rows of `label`, `axis__min`, `axis__max`: the one `label` asked for, else the first `limit`
 * by id. Null without a key or a box.
 */
export const labelBoxSql = (
  columns: readonly BoxColumn[],
  url: string,
  ask: { label: number } | { limit: number },
): string | null => {
  const { key, axes } = boxColumns(columns);
  if (!key || axes.length === 0 || ("label" in ask && !Number.isInteger(ask.label))) return null;
  const select = axes.flatMap(({ axis, min, max }) => [
    `${SQL_IDENTIFIER(min)} AS ${SQL_IDENTIFIER(`${axis}__min`)}`,
    `${SQL_IDENTIFIER(max)} AS ${SQL_IDENTIFIER(`${axis}__max`)}`,
  ]);
  const from = `SELECT ${SQL_IDENTIFIER(key)} AS "label", ${select.join(", ")} FROM read_parquet('${url.replaceAll("'", "''")}')`;
  return "label" in ask
    ? `${from} WHERE ${SQL_IDENTIFIER(key)} = ${ask.label} LIMIT 1`
    : `${from} ORDER BY ${SQL_IDENTIFIER(key)} LIMIT ${ask.limit}`;
};

export const rowToBox = (row: Record<string, unknown>): LabelBox => {
  const box: LabelBox = {};
  for (const [column, value] of Object.entries(row)) {
    if (column === "label") continue;
    const [axis, side] = column.split("__");
    (box[axis] ??= [0, 0])[side === "min" ? 0 : 1] = Number(value);
  }
  return box;
};

export type LabelTarget = {
  /** The box's world corners: the layer's lattice is corner-anchored, so `[min, max)` voxels ARE corners. */
  world: THREE.Box3;
  /** Non-rendered axes (`t`) to move to: the box's first position along each. */
  dims: Record<string, number>;
};

/** Where a label's box lies in the world, through the layer that draws its mask. */
export const labelTarget = (
  box: LabelBox,
  layer: VoxelBoxLayer & { affineMatrix: number[][] | null; tAxis?: string | null },
): LabelTarget => {
  const grid = layerGridShape(layer);
  const rendered = [layer.xAxis, layer.yAxis, layer.zAxis];
  const min = new THREE.Vector3();
  const max = new THREE.Vector3();
  rendered.forEach((axis, k) => {
    // An axis the table does not bound is the whole grid along it.
    const [low, high] = (axis && box[axis]) || [0, grid[k]];
    min.setComponent(k, low);
    max.setComponent(k, high);
  });
  const world = new THREE.Box3().setFromPoints(
    [0, 1, 2, 3, 4, 5, 6, 7].map((corner) =>
      new THREE.Vector3(
        corner & 1 ? max.x : min.x,
        corner & 2 ? max.y : min.y,
        corner & 4 ? max.z : min.z,
      ).applyMatrix4(affineToMatrix4(layer.affineMatrix)),
    ),
  );
  const dims: Record<string, number> = {};
  for (const [axis, [low]] of Object.entries(box)) {
    if (!rendered.includes(axis)) dims[axis] = low;
  }
  return { world, dims };
};
