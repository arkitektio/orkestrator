import { describe, expect, it } from "vitest";

import { detailIds, type DescendantsLike } from "./derived";

const node = (key: string, parent: string, depth = 1) => {
  const [prefix, id] = key.split(":");
  const kind = (
    {
      dataset: "DATASET",
      tabledataset: "TABLE_DATASET",
      sparsedataset: "SPARSE_DATASET",
      meshcollection: "MESH_COLLECTION",
      file: "FILE",
    } as const
  )[prefix as "dataset"];
  return { key, kind, id, name: key, depth, parent };
};

// raw (drawn) -> mask -> objects; raw -> projection; raw -> export.tif; raw -> matrix -> meshes
const WALK: DescendantsLike[] = [
  {
    root: "dataset:1",
    more: false,
    nodes: [
      node("dataset:2", "dataset:1"),
      node("dataset:3", "dataset:1"),
      node("file:9", "dataset:1"),
      node("sparsedataset:5", "dataset:1"),
      node("tabledataset:4", "dataset:2", 2),
      node("meshcollection:6", "sparsedataset:5", 2),
    ],
  },
];

describe("detailIds", () => {
  it("asks each kind's list for its own and the drawn roots, never a sparse matrix or a file", () => {
    expect(detailIds(WALK)).toEqual({
      datasets: ["1", "2", "3"],
      tables: ["4"],
      meshes: ["6"],
      networks: [],
      annotations: [],
    });
  });
});
