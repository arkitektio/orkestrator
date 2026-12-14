/**
 * The Add layer dialog's lineage: what the scene draws, what its data was made
 * from and what was made from it, as a small graph (the lineage graph's look,
 * none of its exploring). Read off the picker's own derivation graph, so it
 * shows exactly the rows the list would have offered under "↑" and "↓".
 *
 * Pure: type-only imports, so it runs in vitest's `node` environment.
 */

import type { Entry } from "./candidates";
import type { StagedScene } from "./engine";
import type { DerivationGraph, NodeKey, NodeKind } from "./spaceGraph";

export type LineageViewNode = {
  key: NodeKey;
  name: string;
  kind: NodeKind | "model";
  /** Drawn by the scene already: shown, not offered. */
  staged: boolean;
  /** What a click offers; none for a staged node. */
  entry?: Entry;
};

export type LineageViewEdge = {
  id: string;
  /** What it was made from. */
  source: NodeKey;
  /** What was made. */
  target: NodeKey;
  /** Read off the entry's relation (through nodes not shown), not a recorded edge. */
  indirect: boolean;
};

export type LineageView = { nodes: LineageViewNode[]; edges: LineageViewEdge[] };

const entryKind = (entry: Entry): LineageViewNode["kind"] => (entry.kind === "model" ? "model" : entry.kind);

/**
 * The parents and children `entries` of what the scene draws, and the staged nodes they
 * hang from. Edges are the graph's derivation edges among them (parent → child); an entry
 * none of those reaches hangs from the staged node its relation names, marked `indirect`.
 * A staged node nothing hangs from is left out.
 */
export const lineageView = (graph: DerivationGraph, staged: StagedScene, entries: readonly Entry[]): LineageView => {
  const offered = new Map(entries.map((entry) => [entry.nodeKey, entry]));
  const inView = (key: NodeKey) => offered.has(key) || staged.nodes.has(key);

  const edges = new Map<string, LineageViewEdge>();
  for (const edge of graph.edges.values()) {
    if (!edge.derivation || !edge.input || !edge.output) continue;
    const child = graph.spaceOwner.get(edge.input);
    const parent = graph.spaceOwner.get(edge.output);
    if (!child || !parent || child === parent || !inView(child) || !inView(parent)) continue;
    const id = `${parent}->${child}`;
    if (!edges.has(id)) edges.set(id, { id, source: parent, target: child, indirect: false });
  }

  const touched = () => new Set([...edges.values()].flatMap((edge) => [edge.source, edge.target]));
  const reached = touched();
  for (const entry of entries) {
    if (reached.has(entry.nodeKey)) continue;
    const via = entry.relation?.via.key;
    if (!via || !staged.nodes.has(via) || via === entry.nodeKey) continue;
    const [source, target] = entry.relation?.kind === "source" ? [entry.nodeKey, via] : [via, entry.nodeKey];
    const id = `${source}->${target}`;
    if (!edges.has(id)) edges.set(id, { id, source, target, indirect: true });
  }

  const linked = touched();
  const nodes: LineageViewNode[] = [];
  for (const key of staged.nodes) {
    if (!linked.has(key) || offered.has(key)) continue;
    const node = graph.nodes.get(key);
    nodes.push({ key, name: node?.name ?? key, kind: node?.kind ?? "dataset", staged: true });
  }
  for (const entry of entries) {
    nodes.push({ key: entry.nodeKey, name: entry.name, kind: entryKind(entry), staged: false, entry });
  }
  return { nodes, edges: [...edges.values()] };
};
