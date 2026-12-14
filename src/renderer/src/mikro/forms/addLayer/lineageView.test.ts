import { describe, expect, it } from "vitest";

import type { Entry } from "./candidates";
import type { StagedScene } from "./engine";
import { lineageView } from "./lineageView";
import type { DerivationGraph, GraphEdge, GraphNode } from "./spaceGraph";

const node = (key: string, name: string): GraphNode => ({
  key,
  kind: "dataset",
  id: key.split(":")[1],
  name,
  spaces: new Set([`cs-${key}`]),
});

/** `child` was computed from `parent`: the child's space maps into the parent's. */
const derivation = (child: string, parent: string): GraphEdge => ({
  id: `${child}~${parent}`,
  kind: "IDENTITY",
  valueRelation: null,
  input: `cs-${child}`,
  output: `cs-${parent}`,
  derivation: true,
  ordinal: 0,
});

const graphOf = (nodes: GraphNode[], edges: GraphEdge[]): DerivationGraph => ({
  spaces: new Map(),
  nodes: new Map(nodes.map((n) => [n.key, n])),
  edges: new Map(edges.map((e) => [e.id, e])),
  spaceOwner: new Map(nodes.map((n) => [`cs-${n.key}`, n.key])),
  depth: "tree",
});

const staged = (...keys: string[]): StagedScene => ({ layers: [], nodes: new Set(keys), spaces: new Set() });

const entry = (key: string, name: string, relation: "source" | "derived", via: string): Entry =>
  ({
    kind: "dataset",
    key,
    id: key.split(":")[1],
    name,
    specs: [],
    lenses: [],
    nodeKey: key,
    relation: { kind: relation, depth: 1, via: { key: via, name: via }, summary: "", rank: 1 },
  }) as unknown as Entry;

describe("lineageView", () => {
  const raw = node("ArrayDataset:1", "raw");
  const mask = node("ArrayDataset:2", "mask");
  const labels = node("ArrayDataset:3", "labels");
  const other = node("ArrayDataset:9", "other");

  it("draws what the scene shows and what it was made from and into, parent to child", () => {
    const graph = graphOf([raw, mask, labels, other], [derivation("ArrayDataset:2", "ArrayDataset:1"), derivation("ArrayDataset:3", "ArrayDataset:2")]);
    const view = lineageView(graph, staged("ArrayDataset:2", "ArrayDataset:9"), [
      entry("ArrayDataset:1", "raw", "source", "ArrayDataset:2"),
      entry("ArrayDataset:3", "labels", "derived", "ArrayDataset:2"),
    ]);
    expect(view.edges.map((e) => `${e.source}->${e.target}`).sort()).toEqual([
      "ArrayDataset:1->ArrayDataset:2",
      "ArrayDataset:2->ArrayDataset:3",
    ]);
    // The staged mask is shown, not offered; the unrelated staged dataset is left out.
    expect(view.nodes.map((n) => [n.name, n.staged])).toEqual([
      ["mask", true],
      ["raw", false],
      ["labels", false],
    ]);
    expect(view.edges.every((e) => !e.indirect)).toBe(true);
  });

  it("hangs an entry no recorded edge reaches from the staged node it relates through", () => {
    const graph = graphOf([raw, labels], []);
    const view = lineageView(graph, staged("ArrayDataset:1"), [entry("ArrayDataset:3", "labels", "derived", "ArrayDataset:1")]);
    expect(view.edges).toEqual([
      { id: "ArrayDataset:1->ArrayDataset:3", source: "ArrayDataset:1", target: "ArrayDataset:3", indirect: true },
    ]);
  });

  it("points a parent at what it was made into", () => {
    const graph = graphOf([raw, mask], []);
    const view = lineageView(graph, staged("ArrayDataset:2"), [entry("ArrayDataset:1", "raw", "source", "ArrayDataset:2")]);
    expect(view.edges[0]).toMatchObject({ source: "ArrayDataset:1", target: "ArrayDataset:2", indirect: true });
  });
});
