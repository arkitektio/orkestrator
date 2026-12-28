import { InMemoryCache } from "@apollo/client";
import { describe, expect, it } from "vitest";
import { MIKRO_TYPE_POLICIES } from "@/core/connection/graphql/cachePolicies";
import {
  GetLineageDocument,
  GetLineageQuery,
  GetLineageQueryVariables,
  HomeRootsDocument,
  HomeRootsQuery,
  HomeRootsQueryVariables,
  LineageNodeKind,
} from "@/mikro/api/graphql";
import mikroResult from "@/mikro/api/fragments";

const node = (kind: LineageNodeKind, id: string, depth: number) => ({
  __typename: "LineageNode" as const,
  key: `${kind}:${id}`,
  kind,
  id,
  name: `${kind} ${id}`,
  derivationKey: null,
  snapshot: null,
  depth,
  createdAt: null,
  taskId: null,
  hasMoreUp: false,
  hasMoreDown: false,
  lensCount: 0,
  lenses: [],
  axes: [],
  dtype: null,
  levels: 0,
  app: null,
  creator: null,
  origin: null,
  restsOnJudged: false,
  steps: [],
});

const answer = (root: string, nodes: ReturnType<typeof node>[]): GetLineageQuery => ({
  lineage: { __typename: "Lineage", root, truncated: false, nodes, edges: [] },
});

const write = (cache: InMemoryCache, variables: GetLineageQueryVariables, data: GetLineageQuery) =>
  cache.writeQuery({ query: GetLineageDocument, variables, data });

const read = (cache: InMemoryCache, variables: GetLineageQueryVariables) =>
  cache.readQuery<GetLineageQuery, GetLineageQueryVariables>({ query: GetLineageDocument, variables });

describe("the lineage in mikro's cache", () => {
  it("keeps a file and a dataset sharing an id apart, and one walk's depths out of another", () => {
    const cache = new InMemoryCache({ possibleTypes: mikroResult.possibleTypes, typePolicies: MIKRO_TYPE_POLICIES });
    const fromFile = { start: { kind: LineageNodeKind.File, id: "4" }, up: 1, down: 3 };
    const fromDataset = { start: { kind: LineageNodeKind.Dataset, id: "4" }, up: 1, down: 3 };

    write(cache, fromFile, answer("FILE:4", [node(LineageNodeKind.File, "4", 0), node(LineageNodeKind.Dataset, "4", 1)]));
    write(cache, fromDataset, answer("DATASET:4", [node(LineageNodeKind.Dataset, "4", 0), node(LineageNodeKind.File, "4", -1)]));

    expect(read(cache, fromFile)?.lineage.nodes.map((n) => [n.kind, n.depth])).toEqual([
      [LineageNodeKind.File, 0],
      [LineageNodeKind.Dataset, 1],
    ]);
    expect(read(cache, fromDataset)?.lineage.nodes.map((n) => [n.kind, n.depth])).toEqual([
      [LineageNodeKind.Dataset, 0],
      [LineageNodeKind.File, -1],
    ]);
  });
});

describe("the recent roots in mikro's cache", () => {
  it("lists a file and a dataset sharing an id as two roots", () => {
    const cache = new InMemoryCache({ possibleTypes: mikroResult.possibleTypes, typePolicies: MIKRO_TYPE_POLICIES });
    const root = (kind: LineageNodeKind, id: string) => ({
      __typename: "RootNode" as const,
      key: `${kind}:${id}`,
      kind,
      id,
      name: `${kind} ${id}`,
      createdAt: null,
    });
    const variables: HomeRootsQueryVariables = { pagination: { limit: 12 } };
    cache.writeQuery({
      query: HomeRootsDocument,
      variables,
      data: { roots: [root(LineageNodeKind.File, "4"), root(LineageNodeKind.Dataset, "4")] },
    });

    const read = cache.readQuery<HomeRootsQuery, HomeRootsQueryVariables>({ query: HomeRootsDocument, variables });
    expect(read?.roots.map((r) => r.key)).toEqual([`${LineageNodeKind.File}:4`, `${LineageNodeKind.Dataset}:4`]);
  });
});
