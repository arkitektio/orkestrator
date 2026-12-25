/**
 * Helpers over the server's `descendants` walk: node keys and the ids to ask
 * details for.
 *
 * Pure: type-only imports from the generated api, so it runs in vitest's
 * `node` environment.
 */

import type { LineageNodeKind } from "../../api/graphql";

/** A node key as the server spells it: `dataset:12`, `tabledataset:4`. */
const KEY_PREFIX: Record<`${LineageNodeKind}`, string> = {
  DATASET: "dataset",
  TABLE_DATASET: "tabledataset",
  SPARSE_DATASET: "sparsedataset",
  MESH_COLLECTION: "meshcollection",
  NETWORK_COLLECTION: "networkcollection",
  ANNOTATION_COLLECTION: "annotationcollection",
  FIXTURE: "fixture",
  FILE: "file",
  ANNOTATION: "annotation",
  SCALAR_DATASET: "scalardataset",
  ENTITY: "entity",
  ENTITY_KIND: "entitykind",
  LEVEL: "level",
  ANCHOR: "anchor",
  INSTRUMENT: "instrument",
  RECORDING: "recording",
};

export const nodeKey = (kind: `${LineageNodeKind}`, id: string) => `${KEY_PREFIX[kind]}:${id}`;

export type DescendantsLike = {
  root: string;
  more: boolean;
  nodes: readonly {
    key: string;
    kind: `${LineageNodeKind}`;
    id: string;
    name: string;
    depth: number;
    parent: string;
  }[];
};

/** What the form needs of a child: the whole lens it opens on, and where that lens lives. */
export type ChildDetail = { wholeLens: string | null; space: string | null };

const KIND_OF_PREFIX = Object.fromEntries(
  Object.entries(KEY_PREFIX).map(([kind, prefix]) => [prefix, kind]),
) as Record<string, `${LineageNodeKind}`>;

/** A node key read back: `dataset:12` → DATASET 12. */
export const parseNodeKey = (key: string): { kind: `${LineageNodeKind}`; id: string } | null => {
  const at = key.indexOf(":");
  const kind = KIND_OF_PREFIX[key.slice(0, at)];
  return at > 0 && kind ? { kind, id: key.slice(at + 1) } : null;
};

/**
 * What to look up, by the list each kind's details come from: every child,
 * and every drawn container (for its name).
 */
export const detailIds = (descendants: readonly DescendantsLike[]) => {
  const ids = {
    datasets: new Set<string>(),
    tables: new Set<string>(),
    meshes: new Set<string>(),
    networks: new Set<string>(),
    annotations: new Set<string>(),
  };
  const into: Partial<Record<`${LineageNodeKind}`, Set<string>>> = {
    DATASET: ids.datasets,
    TABLE_DATASET: ids.tables,
    MESH_COLLECTION: ids.meshes,
    NETWORK_COLLECTION: ids.networks,
    ANNOTATION_COLLECTION: ids.annotations,
  };
  for (const entry of descendants) {
    const root = parseNodeKey(entry.root);
    if (root) into[root.kind]?.add(root.id);
    for (const node of entry.nodes) into[node.kind]?.add(node.id);
  }
  return {
    datasets: [...ids.datasets],
    tables: [...ids.tables],
    meshes: [...ids.meshes],
    networks: [...ids.networks],
    annotations: [...ids.annotations],
  };
};
