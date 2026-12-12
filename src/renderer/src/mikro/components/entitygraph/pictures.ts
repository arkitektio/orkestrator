import { EntityGraphEdgeKind, EntityGraphNodeKind } from "../../api/graphql";
import type { EntityGraphState, GraphNode } from "./entityGraph";

/**
 * The two ways the entity graph is drawn:
 *
 * - LINEAGE: on a time axis, a lane per thing (`lineageLanes.ts`, drawn by
 *   `EntityLineageFlow`): what each went through, what it was made from and
 *   what was made from it.
 * - PARTS: what is made of what, as a tree, whole above part, laid out in
 *   layers (here, drawn by `EntityGraphFlow`); relations are side links; the
 *   data about a thing is a count on its tile. Four or more parts of one kind
 *   of one whole are one stacked tile until opened; the start is never folded
 *   into one.
 */
export type GraphView = "lineage" | "parts";

export type PicNode =
  | { type: "thing"; id: string; node: GraphNode; root: boolean; data: number }
  | { type: "group"; id: string; members: GraphNode[]; data: number };

export type PicEdge = {
  id: string;
  source: string;
  target: string;
  label?: string;
  /** part: whole to part; relation: a side link. */
  style: "part" | "relation";
  /** Whether the layout orders by it: a relation is drawn, never followed. */
  layout: boolean;
  /** The things it carries (the part): what puts it on the start's path. */
  carries: string[];
};

export type Picture = { nodes: PicNode[]; edges: PicEdge[] };

/** From this many siblings of one kind on, they are one stacked tile. */
export const GROUP_AT = 4;

/**
 * Which tile shows each thing: its own, or its siblings' stack. Siblings are
 * things with one whole and one kind; opened stacks and the start stay apart.
 */
const groupSiblings = (
  things: GraphNode[],
  parentOf: (thing: GraphNode) => string | null,
  roots: ReadonlySet<string>,
  opened: ReadonlySet<string>,
) => {
  const sets = new Map<string, GraphNode[]>();
  for (const thing of things) {
    const parent = parentOf(thing);
    if (!parent || roots.has(thing.key)) continue;
    const id = `group:${parent}:${thing.entityKind?.id ?? "?"}`;
    sets.set(id, [...(sets.get(id) ?? []), thing]);
  }
  const shownAs = new Map<string, string>();
  const groups = new Map<string, GraphNode[]>();
  for (const [id, members] of sets) {
    if (members.length < GROUP_AT || opened.has(id)) continue;
    groups.set(id, members);
    for (const member of members) shownAs.set(member.key, id);
  }
  return { shown: (key: string) => shownAs.get(key) ?? key, groups };
};

/** Edges collected by their two ends, each remembering the things it carries. */
const edgeBook = () => {
  const book = new Map<string, Omit<PicEdge, "carries"> & { carries: GraphNode[] }>();
  return {
    add: (edge: Omit<PicEdge, "id" | "carries">, carries?: GraphNode) => {
      const id = `${edge.source}>${edge.target}`;
      const had = book.get(id);
      if (had) {
        if (carries && !had.carries.some((thing) => thing.key === carries.key)) had.carries.push(carries);
        return;
      }
      book.set(id, { ...edge, id, carries: carries ? [carries] : [] });
    },
    all: () => [...book.values()],
  };
};

export const partsPicture = (state: EntityGraphState, opened: ReadonlySet<string> = new Set()): Picture => {
  const edges = Object.values(state.edges);
  const roots = new Set(state.roots);
  const things = Object.values(state.nodes).filter((node) => node.kind === EntityGraphNodeKind.Entity);
  const wholeOf = (thing: GraphNode) =>
    edges.find((edge) => edge.kind === EntityGraphEdgeKind.PartOf && edge.source === thing.key && state.nodes[edge.target])?.target ?? null;
  const { shown, groups } = groupSiblings(things, wholeOf, roots, opened);
  const dataOf = (keys: string[]) =>
    new Set(edges.filter((edge) => edge.kind === EntityGraphEdgeKind.Mentions && keys.includes(edge.source)).map((edge) => edge.target)).size;

  const book = edgeBook();
  for (const thing of things) {
    const whole = wholeOf(thing);
    if (whole) book.add({ source: shown(whole), target: shown(thing.key), style: "part", layout: true }, thing);
  }
  for (const edge of edges) {
    if (edge.kind !== EntityGraphEdgeKind.Relation || !state.nodes[edge.source] || !state.nodes[edge.target]) continue;
    const label = edge.sourceFeature && edge.sourceFeature !== "general" ? `${edge.label ?? "relates to"} (${edge.sourceFeature})` : (edge.label ?? "relates to");
    book.add({ source: shown(edge.source), target: shown(edge.target), style: "relation", label, layout: false });
  }
  return {
    nodes: [
      ...things
        .filter((thing) => shown(thing.key) === thing.key)
        .map((node): PicNode => ({ type: "thing", id: node.key, node, root: roots.has(node.key), data: dataOf([node.key]) })),
      ...[...groups].map(([id, members]): PicNode => ({ type: "group", id, members, data: dataOf(members.map((m) => m.key)) })),
    ],
    edges: book.all().map(({ carries, ...edge }): PicEdge => ({ ...edge, carries: carries.map((thing) => thing.key) })),
  };
};

/**
 * The start's own path through the parts: the chain of wholes above it (its
 * brain, its mouse), and the tiles those lines join. Only an entity start has
 * one: an event or a project's members are many paths.
 */
export const spineOf = (state: EntityGraphState, picture: Picture): { nodes: Set<string>; edges: Set<string> } => {
  const starts = state.roots.filter((root) => state.nodes[root]?.kind === EntityGraphNodeKind.Entity);
  if (starts.length !== 1) return { nodes: new Set(), edges: new Set() };
  const line = new Set(starts);
  for (let at: string | undefined = starts[0]; at; ) {
    const whole: string | undefined = Object.values(state.edges).find((edge) => edge.kind === EntityGraphEdgeKind.PartOf && edge.source === at)?.target;
    if (!whole || line.has(whole)) break;
    line.add(whole);
    at = whole;
  }
  const edges = picture.edges.filter((edge) => edge.style !== "relation" && edge.carries.some((key) => line.has(key)));
  return {
    nodes: new Set([...starts, ...edges.flatMap((edge) => [edge.source, edge.target])]),
    edges: new Set(edges.map((edge) => edge.id)),
  };
};

type XY = { x: number; y: number };

/**
 * Lays a layered picture out around its spine: the spine's tiles one above
 * the other down the middle (x = 0), and in every layer the rest moved out to
 * the side they were already on, packed outwards from the middle in the order
 * the layout gave them. Positions are top-left, as the layout's.
 */
export const centerOnSpine = (
  positions: ReadonlyMap<string, XY>,
  sizes: ReadonlyMap<string, { width: number; height: number }>,
  spine: ReadonlySet<string>,
  gap: number,
): Map<string, XY> => {
  const centre = (id: string) => positions.get(id)!.x + sizes.get(id)!.width / 2;
  const onSpine = [...positions.keys()].filter((id) => spine.has(id));
  if (onSpine.length === 0) return new Map(positions);
  const spineX = onSpine.reduce((sum, id) => sum + centre(id), 0) / onSpine.length;
  const layers = new Map<number, string[]>();
  for (const [id, at] of positions) layers.set(at.y, [...(layers.get(at.y) ?? []), id]);

  const placed = new Map<string, XY>();
  for (const [y, ids] of layers) {
    const middle = ids.filter((id) => spine.has(id)).sort((a, b) => centre(a) - centre(b));
    const width = middle.reduce((sum, id) => sum + sizes.get(id)!.width, 0) + gap * Math.max(0, middle.length - 1);
    let x = -width / 2;
    for (const id of middle) {
      placed.set(id, { x, y });
      x += sizes.get(id)!.width + gap;
    }
    const rest = ids.filter((id) => !spine.has(id));
    let right = width / 2 + gap * 2;
    for (const id of rest.filter((id) => centre(id) >= spineX).sort((a, b) => centre(a) - centre(b))) {
      placed.set(id, { x: right, y });
      right += sizes.get(id)!.width + gap;
    }
    let left = -width / 2 - gap * 2;
    for (const id of rest.filter((id) => centre(id) < spineX).sort((a, b) => centre(b) - centre(a))) {
      left -= sizes.get(id)!.width;
      placed.set(id, { x: left, y });
      left -= gap;
    }
  }
  return placed;
};

/** Each view asks the server only for the lines it draws. */
export const INCLUDE: Record<GraphView, EntityGraphEdgeKind[]> = {
  lineage: [EntityGraphEdgeKind.Participates, EntityGraphEdgeKind.MadeFrom, EntityGraphEdgeKind.Mentions],
  parts: [EntityGraphEdgeKind.PartOf, EntityGraphEdgeKind.Relation, EntityGraphEdgeKind.Mentions],
};

/** How far out each view walks by default: the lineage starts at the start (its events, what it came from and what came of it) and grows on click. */
export const DEFAULT_DEPTH: Record<GraphView, number> = { lineage: 1, parts: 3 };
