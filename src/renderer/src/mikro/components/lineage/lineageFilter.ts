import { LineageNodeKind, Origin } from "@/mikro/api/graphql";
import { KIND_LABEL, LineageEdgeData, LineageNodeData, LineageState } from "./lineageGraph";
import { STEP_TYPES, stepTypeOf } from "./lineageSteps";

/**
 * What the filters group by. Two sorts:
 *
 * - **Object facets** (`app`, `user`, `object`, `origin`) describe a node: the app it was
 *   made with and the user it was made for (its creation's provenance record,
 *   task or not, so an upload names its app too), its kind, and whether a person judged it. Hiding a value
 *   hides those objects, and with them every step in or out of them.
 * - **Step facets** (`action`, `step`) describe an edge: the function its task
 *   ran (from the task's provenance token; a task recorded before rekuest named
 *   functions is "Unknown"), what kind of derivation it is, in the word its line carries
 *   (`stepTypeOf`), and whether a task made it.
 */
export type FacetId = "action" | "app" | "user" | "step" | "object" | "origin";

const NODE_FACETS = ["app", "user", "object", "origin"] as const;
type NodeFacet = (typeof NODE_FACETS)[number];
const EDGE_FACETS = ["action", "step"] as const;
type EdgeFacet = (typeof EDGE_FACETS)[number];

/**
 * What is hidden, per facet: the values switched off. Hiding, not showing, so
 * whatever a later expansion brings in (a new app) is shown until someone
 * switches it off too.
 */
export type LineageFilter = {
  hidden: Partial<Record<FacetId, readonly string[]>>;
  /** Drop the objects no shown step connects to the root any more. */
  pruneUnconnected: boolean;
};

export const EMPTY_FILTER: LineageFilter = { hidden: {}, pruneUnconnected: true };

const FACET_IDS: readonly FacetId[] = ["action", "app", "user", "step", "object", "origin"];

/** The filter as the page's URL keeps it; none is no parameter at all. */
export const serializeFilter = (filter: LineageFilter): string | null =>
  hiddenCount(filter) === 0 && filter.pruneUnconnected
    ? null
    : JSON.stringify({ ...filter.hidden, ...(filter.pruneUnconnected ? {} : { keepUnconnected: true }) });

/** The filter a URL holds; anything unreadable hides nothing rather than failing. */
export const parseFilter = (raw: string | null): LineageFilter => {
  if (!raw) return EMPTY_FILTER;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null || Array.isArray(value)) return EMPTY_FILTER;
    const record = value as Record<string, unknown>;
    const hidden: LineageFilter["hidden"] = {};
    for (const facet of FACET_IDS) {
      const values = record[facet];
      if (!Array.isArray(values)) continue;
      const known = values.filter((entry): entry is string => typeof entry === "string");
      if (known.length > 0) hidden[facet] = known;
    }
    return { hidden, pruneUnconnected: record.keepUnconnected !== true };
  } catch {
    return EMPTY_FILTER;
  }
};

export type FacetValue = { value: string; label: string; count: number };
export type Facet = { id: FacetId; label: string; values: FacetValue[] };

/** The "step" value of an edge no task made: an upload, an ingest by hand. */
export const NO_TASK = "no-task";
/** A node whose creation record names no app (or no user), or a task that names no function. */
export const UNKNOWN = "unknown";

const FACET_LABEL: Record<FacetId, string> = {
  action: "Function",
  app: "App",
  user: "User",
  step: "Step",
  object: "Object",
  origin: "Origin",
};

type Valued = { value: string; label: string };

/** Judged itself wins over resting on something judged; a file or an upload was neither computed nor judged. */
const originOf = (node: LineageNodeData): Valued => {
  if (node.origin === Origin.Judged) return { value: "judged", label: "Judged" };
  if (node.restsOnJudged) return { value: "rests-on-judged", label: "Made from judged" };
  if (node.origin === Origin.Computed) return { value: "computed", label: "Computed" };
  return { value: "brought-in", label: "Brought in or exported" };
};

/** A node's value for each object facet. */
const nodeValues = (node: LineageNodeData): Record<NodeFacet, Valued> => ({
  app: node.app?.identifier
    ? { value: node.app.identifier, label: node.app.identifier }
    : { value: UNKNOWN, label: "Unknown app" },
  // The label is the sub; the picker draws the user through lok's display.
  user: node.creator ? { value: node.creator, label: node.creator } : { value: UNKNOWN, label: "Unknown user" },
  object: { value: node.kind, label: KIND_LABEL[node.kind as LineageNodeKind] ?? node.kind },
  origin: originOf(node),
});

/**
 * An edge's values for the step facets: what kind of derivation it is, "Without a task" where none
 * made it, and the function its task ran, by hash (the same function on any
 * rekuest; a new version is a new hash). A step no task made has no function.
 */
const edgeValues = (edge: LineageEdgeData): Record<EdgeFacet, Valued[]> => {
  const type = stepTypeOf(edge);
  const step: Valued[] = [{ value: type, label: STEP_TYPES[type].label }];
  if (!edge.taskId) {
    step.push({ value: NO_TASK, label: "Without a task" });
    return { step, action: [] };
  }
  const action = edge.action
    ? { value: edge.action.hash, label: edge.action.name || edge.action.hash }
    : { value: UNKNOWN, label: "Unknown function" };
  return { step, action: [action] };
};

const isHidden = (filter: LineageFilter, facet: FacetId, value: string) =>
  filter.hidden[facet]?.includes(value) ?? false;

/**
 * The facets of the graph as it stands, each value with how many objects
 * (object facets) or steps (step facets) carry it, most first, "Unknown"
 * last. A facet with a single value still shows: it says what is there, and
 * lets that be switched off.
 */
export const lineageFacets = (state: LineageState): Facet[] => {
  const counts: Record<FacetId, Map<string, FacetValue>> = {
    action: new Map(),
    app: new Map(),
    user: new Map(),
    step: new Map(),
    object: new Map(),
    origin: new Map(),
  };
  const bump = (facet: FacetId, { value, label }: Valued) => {
    const known = counts[facet].get(value);
    if (known) known.count += 1;
    else counts[facet].set(value, { value, label, count: 1 });
  };

  for (const node of Object.values(state.nodes)) {
    const values = nodeValues(node);
    for (const facet of NODE_FACETS) bump(facet, values[facet]);
  }
  for (const edge of Object.values(state.edges)) {
    if (!(edge.source in state.nodes) || !(edge.target in state.nodes)) continue;
    const values = edgeValues(edge);
    for (const facet of EDGE_FACETS) for (const valued of values[facet]) bump(facet, valued);
  }

  return FACET_IDS
    .map((id) => ({
      id,
      label: FACET_LABEL[id],
      values: [...counts[id].values()].sort(
        (a, b) =>
          Number(a.value === UNKNOWN) - Number(b.value === UNKNOWN) || b.count - a.count || a.label.localeCompare(b.label),
      ),
    }))
    .filter((facet) => facet.values.length > 0);
};

/** How many values are switched off, over every facet: the badge on the button. */
export const hiddenCount = (filter: LineageFilter) =>
  Object.values(filter.hidden).reduce((total, values) => total + (values?.length ?? 0), 0);

export const toggleHidden = (filter: LineageFilter, facet: FacetId, value: string): LineageFilter => {
  const current = filter.hidden[facet] ?? [];
  const next = current.includes(value) ? current.filter((candidate) => candidate !== value) : [...current, value];
  return { ...filter, hidden: { ...filter.hidden, [facet]: next } };
};

/**
 * The graph with the filter applied: what `toFlow` draws.
 *
 * An object goes when any of its object-facet values is switched off; the
 * root always stays (it is what the page is about). An edge goes when either
 * end went, or any of its step values is switched off.
 *
 * With `pruneUnconnected`, an object goes too when no shown edge links it to
 * the root any more, either way round: hiding an app's objects should hide
 * what was made from them, not leave it floating. Without it, every object
 * not hidden itself stays, linked or not.
 */
export const applyLineageFilter = (
  state: LineageState,
  filter: LineageFilter,
): { state: LineageState; hiddenEdges: number; hiddenNodes: number } => {
  if (hiddenCount(filter) === 0) return { state, hiddenEdges: 0, hiddenNodes: 0 };

  const nodes: LineageState["nodes"] = {};
  for (const [key, node] of Object.entries(state.nodes)) {
    const values = nodeValues(node);
    if (key === state.root || !NODE_FACETS.some((facet) => isHidden(filter, facet, values[facet].value))) {
      nodes[key] = node;
    }
  }

  const edges: LineageState["edges"] = {};
  let considered = 0;
  for (const [key, edge] of Object.entries(state.edges)) {
    if (!(edge.source in state.nodes) || !(edge.target in state.nodes)) continue;
    considered += 1;
    if (!(edge.source in nodes) || !(edge.target in nodes)) continue;
    const values = edgeValues(edge);
    if (!EDGE_FACETS.some((facet) => values[facet].some(({ value }) => isHidden(filter, facet, value)))) {
      edges[key] = edge;
    }
  }

  let kept = nodes;
  if (filter.pruneUnconnected) {
    const neighbours = new Map<string, string[]>();
    const link = (from: string, to: string) => {
      const list = neighbours.get(from) ?? [];
      list.push(to);
      neighbours.set(from, list);
    };
    for (const edge of Object.values(edges)) {
      link(edge.source, edge.target);
      link(edge.target, edge.source);
    }
    const reached = new Set([state.root]);
    const queue = [state.root];
    while (queue.length > 0) {
      for (const next of neighbours.get(queue.pop()!) ?? []) {
        if (!reached.has(next)) {
          reached.add(next);
          queue.push(next);
        }
      }
    }
    kept = {};
    for (const [key, node] of Object.entries(nodes)) if (reached.has(key)) kept[key] = node;
    for (const [key, edge] of Object.entries(edges)) {
      if (!(edge.source in kept) || !(edge.target in kept)) delete edges[key];
    }
  }

  return {
    state: { ...state, nodes: kept, edges },
    hiddenEdges: considered - Object.keys(edges).length,
    hiddenNodes: Object.keys(state.nodes).length - Object.keys(kept).length,
  };
};
