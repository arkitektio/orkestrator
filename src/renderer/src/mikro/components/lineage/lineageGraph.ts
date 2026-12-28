import { GetLineageQuery, LineageNodeKind } from "@/mikro/api/graphql";
import { bundlesOf, type Bundle, type Grouping } from "./lineageBundles";
import { stepsOf, type LineageStep } from "./lineageSteps";

export type LineageAnswer = GetLineageQuery["lineage"];
export type LineageNodeData = LineageAnswer["nodes"][number];
export type LineageEdgeData = LineageAnswer["edges"][number];

/** What a node is called: a derived one by what its app calls this output ("mask"), a root or a file by its name. */
export const titleOf = ({ name, derivationKey }: { name: string; derivationKey?: string | null }): string =>
  derivationKey && derivationKey !== "root" ? derivationKey : name;

export type Direction = "up" | "down";

/**
 * Everything walked so far, merged across answers. The first answer is rooted
 * at the page's object; every later one at the node someone stepped from, so
 * the graph only ever grows.
 *
 * Records, not Maps: this is React state and is replaced, never mutated.
 */
export type LineageState = {
  root: string;
  nodes: Record<string, LineageNodeData>;
  edges: Record<string, LineageEdgeData>;
  /** Whether any answer stopped at its limit before its depth. */
  truncated: boolean;
  /**
   * Each node and direction an answer was rooted at (`walkKey`): every
   * neighbour that way is in the graph, up to the server's fan-out cap. A
   * walked node that still "has more" is capped, and asking again would bring
   * the same answer.
   */
  walked: Record<string, true>;
};

/** Where a later answer came from: the node it was rooted at, and which way it walked. */
export type Expansion = { key: string; direction: Direction | "both" };

export const walkKey = (key: string, direction: Direction) => `${key}:${direction}`;

const directionsOf = (direction: Expansion["direction"]): Direction[] =>
  direction === "both" ? ["up", "down"] : [direction];

/**
 * What one step from a node that way would bring: `"more"` when there is
 * something not yet in the graph, `"capped"` when the node was walked and
 * the server still left some out (too many to draw), `null` when everything
 * that way is already here.
 */
export const walkState = (state: LineageState, key: string, direction: Direction): "more" | "capped" | null => {
  const node = state.nodes[key];
  if (!node || !(direction === "up" ? node.hasMoreUp : node.hasMoreDown)) return null;
  return state.walked[walkKey(key, direction)] ? "capped" : "more";
};

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Fold one answer into the graph.
 *
 * **Depth** stays relative to the page's root: an answer rooted at a node
 * `d` hops out reports its own depths, which shift by `d`. A node reached
 * both ways keeps the nearer.
 *
 * **"More"** can only ever be cleared. An answer says a node has more when a
 * neighbour of it is outside THAT answer; the merged graph holds every answer,
 * so a node is missing something only if every answer that saw it said so —
 * `old && new`. The one exception is the node an expansion was rooted at, in
 * the direction(s) it went: there the answer is authoritative (it saw all of
 * that node's neighbours that way, up to the fan-out cap, and says whether it
 * was capped).
 *
 * **Identity** is kept where nothing changed: `nodes` and `edges` stay the
 * same objects when the answer added nothing to them, and the whole state
 * when it added nothing at all, so a step that found nothing new never makes
 * the picture lay itself out again.
 */
export const mergeLineage = (
  state: LineageState | null,
  answer: LineageAnswer,
  expansion?: Expansion,
): LineageState => {
  const nodes = { ...(state?.nodes ?? {}) };
  const edges = { ...(state?.edges ?? {}) };
  let nodesChanged = !state;
  let edgesChanged = !state;
  const offset = state ? (nodes[answer.root]?.depth ?? 0) : 0;
  const walkedHere = expansion ? directionsOf(expansion.direction) : [];

  for (const incoming of answer.nodes) {
    const depth = incoming.depth + offset;
    const known = nodes[incoming.key];
    if (!known) {
      nodes[incoming.key] = { ...incoming, depth };
      nodesChanged = true;
      continue;
    }
    let hasMoreUp = known.hasMoreUp && incoming.hasMoreUp;
    let hasMoreDown = known.hasMoreDown && incoming.hasMoreDown;
    if (expansion?.key === incoming.key) {
      if (walkedHere.includes("up")) hasMoreUp = incoming.hasMoreUp;
      if (walkedHere.includes("down")) hasMoreDown = incoming.hasMoreDown;
    }
    const nearer = Math.abs(depth) < Math.abs(known.depth) ? depth : known.depth;
    if (nearer !== known.depth || hasMoreUp !== known.hasMoreUp || hasMoreDown !== known.hasMoreDown) {
      nodes[incoming.key] = { ...known, depth: nearer, hasMoreUp, hasMoreDown };
      nodesChanged = true;
    }
  }

  for (const edge of answer.edges) {
    if (edges[edge.key] && sameJson(edges[edge.key], edge)) continue;
    edges[edge.key] = edge;
    edgesChanged = true;
  }

  let walked = state?.walked ?? {};
  if (expansion) {
    const keys = walkedHere.map((direction) => walkKey(expansion.key, direction)).filter((key) => !walked[key]);
    if (keys.length > 0) walked = { ...walked, ...Object.fromEntries(keys.map((key) => [key, true as const])) };
  }

  const truncated = (state?.truncated ?? false) || answer.truncated;
  if (state && !nodesChanged && !edgesChanged && walked === state.walked && truncated === state.truncated) return state;

  return {
    root: state?.root ?? answer.root,
    nodes: nodesChanged || !state ? nodes : state.nodes,
    edges: edgesChanged || !state ? edges : state.edges,
    truncated,
    walked,
  };
};

/** The smart identifier for a node kind, where one exists. */
export const IDENTIFIER_BY_KIND: Partial<Record<LineageNodeKind, string>> = {
  [LineageNodeKind.Dataset]: "@mikro/arraydataset",
  [LineageNodeKind.File]: "@mikro/file",
  [LineageNodeKind.TableDataset]: "@mikro/tabledataset",
  [LineageNodeKind.SparseDataset]: "@mikro/sparsedataset",
  [LineageNodeKind.MeshCollection]: "@mikro/meshcollection",
  [LineageNodeKind.Annotation]: "@mikro/annotation",
  [LineageNodeKind.ScalarDataset]: "@mikro/scalardataset",
};

/** The lens kind each container kind is cut with: the `__typename` its lens structures carry. */
export const LENS_TYPENAME: Partial<Record<LineageNodeKind, "ArrayLens" | "TableLens" | "SparseLens" | "MeshLens" | "NetworkLens" | "AnnotationLens">> = {
  [LineageNodeKind.Dataset]: "ArrayLens",
  [LineageNodeKind.TableDataset]: "TableLens",
  [LineageNodeKind.SparseDataset]: "SparseLens",
  [LineageNodeKind.MeshCollection]: "MeshLens",
  [LineageNodeKind.NetworkCollection]: "NetworkLens",
  [LineageNodeKind.AnnotationCollection]: "AnnotationLens",
};

/**
 * The handle a data node's outgoing edge leaves from: the row of the lens it
 * was computed from, or the tile itself where there is none (a file).
 */
export const OUT_HANDLE = "out";
export const lensHandle = (lensId: string) => `lens:${lensId}`;
export const sourceHandleOf = (edge: LineageEdgeData) => (edge.sourceLens ? lensHandle(edge.sourceLens) : OUT_HANDLE);

/** The route segment for a node kind, as `/mikro/lineage/:kind/:id` spells it. */
export const KIND_SEGMENT: Record<LineageNodeKind, string> = {
  [LineageNodeKind.Dataset]: "arraydataset",
  [LineageNodeKind.File]: "file",
  [LineageNodeKind.TableDataset]: "tabledataset",
  [LineageNodeKind.SparseDataset]: "sparsedataset",
  [LineageNodeKind.MeshCollection]: "meshcollection",
  [LineageNodeKind.NetworkCollection]: "networkcollection",
  [LineageNodeKind.AnnotationCollection]: "annotationcollection",
  [LineageNodeKind.Fixture]: "fixture",
  [LineageNodeKind.Annotation]: "annotation",
  [LineageNodeKind.ScalarDataset]: "scalardataset",
  // Things and kinds come up as what a trashing takes along (a delete's preflight).
  [LineageNodeKind.Entity]: "entity",
  [LineageNodeKind.EntityKind]: "entitykind",
  // Only in a signed lineage's manifest: no walk reaches one.
  [LineageNodeKind.Level]: "level",
  [LineageNodeKind.Anchor]: "anchor",
  [LineageNodeKind.Instrument]: "instrument",
  [LineageNodeKind.Recording]: "recording",
};

export const kindFromSegment = (segment: string | undefined): LineageNodeKind | undefined =>
  (Object.entries(KIND_SEGMENT) as [LineageNodeKind, string][]).find(
    ([, value]) => value === segment,
  )?.[0];

export const lineageLink = (kind: LineageNodeKind, id: string) =>
  `/mikro/lineage/${KIND_SEGMENT[kind]}/${encodeURIComponent(id)}`;

export const KIND_LABEL: Record<LineageNodeKind, string> = {
  [LineageNodeKind.Dataset]: "Array dataset",
  [LineageNodeKind.File]: "File",
  [LineageNodeKind.TableDataset]: "Table",
  [LineageNodeKind.SparseDataset]: "Sparse dataset",
  [LineageNodeKind.MeshCollection]: "Mesh collection",
  [LineageNodeKind.NetworkCollection]: "Network collection",
  [LineageNodeKind.AnnotationCollection]: "Annotation collection",
  [LineageNodeKind.Fixture]: "Fixture",
  [LineageNodeKind.Annotation]: "Annotation",
  [LineageNodeKind.ScalarDataset]: "Scalar",
  [LineageNodeKind.Entity]: "Entity",
  [LineageNodeKind.EntityKind]: "Kind",
  [LineageNodeKind.Level]: "Resolution level",
  [LineageNodeKind.Anchor]: "Anchor",
  [LineageNodeKind.Instrument]: "Instrument",
  [LineageNodeKind.Recording]: "Recording",
};

export type FlowDataNode = {
  type: "data";
  id: string;
  node: LineageNodeData;
  isRoot: boolean;
};

/** The label on a line, or on a bundle of them. Its place is where the line runs through, so labels never overlap. */
export type FlowLabelNode = { type: "label"; id: string; bundle: Bundle };

export type FlowNode = FlowDataNode | FlowLabelNode;

/** A derivation: from the lens it was computed from to what it made, running through its label. */
export type FlowEdge = {
  id: string;
  step: LineageStep;
  source: string;
  sourceHandle: string;
  target: string;
  /** The label node it runs through. */
  via: string;
  /** Its group's value; none where nothing groups it. */
  group: string | null;
};

/** What the layout sees of a line: its half up to the label, or from there on. */
export type FlowLink = { id: string; source: string; sourceHandle?: string; target: string };

/**
 * The picture: data as nodes, and every derivation as an edge from what it was
 * made from to what was made, with a label saying what KIND it is
 * (`lineageSteps.ts`). Grouped (`by`), the lines of one group that join the
 * same objects run through one label as a bundle (`lineageBundles.ts`).
 *
 * Every line leaves from its lens port (`sourceLens`), so a step that read two
 * lenses of one dataset is two lines, one per lens, through one label.
 *
 * `links` are the same lines for the layout, which places the labels too.
 */
export const toFlow = (
  state: LineageState,
  { by = null }: { by?: Grouping | null } = {},
): { nodes: FlowNode[]; edges: FlowEdge[]; links: FlowLink[] } => {
  const nodes: FlowNode[] = Object.values(state.nodes).map((node) => ({
    type: "data",
    id: node.key,
    node,
    isRoot: node.key === state.root,
  }));
  const edges: FlowEdge[] = [];
  const links = new Map<string, FlowLink>();
  const link = (source: string, target: string, sourceHandle?: string) => {
    const id = `${source}${sourceHandle ? `|${sourceHandle}` : ""}->${target}`;
    links.set(id, { id, source, sourceHandle, target });
  };

  for (const bundle of bundlesOf(stepsOf(state), by)) {
    nodes.push({ type: "label", id: bundle.id, bundle });
    for (const step of bundle.steps) {
      for (const sourceHandle of new Set(step.edges.map(sourceHandleOf))) {
        edges.push({
          id: `${step.id}@${sourceHandle}`,
          step,
          source: step.source,
          sourceHandle,
          target: step.target,
          via: bundle.id,
          group: bundle.group?.value ?? null,
        });
        link(step.source, bundle.id, sourceHandle);
      }
      link(bundle.id, step.target);
    }
  }
  return { nodes, edges, links: [...links.values()] };
};
