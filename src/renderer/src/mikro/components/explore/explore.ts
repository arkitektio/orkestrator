/**
 * Exploring a graph by unfolding it: the part every explorable canvas shares
 * (the lineage graph, the coordinate graph), whatever its nodes and edges are.
 *
 * A graph is loaded piece by piece and drawn from one root outwards: what is
 * drawn is the root, and everything reached from it by stepping through the
 * nodes someone unfolded, the way they are unfolded. Folding hides, it never
 * forgets: everything loaded stays loaded, so unfolding again is instant.
 *
 * Directions follow the edges: `up` is towards an edge's source (a node's
 * parents, what maps into it), `down` towards its target (its children, where
 * it maps to).
 */

export type Direction = "up" | "down";
/** One way, or both at once. */
export type Way = Direction | "both";

export const directionsOf = (way: Way): Direction[] => (way === "both" ? ["up", "down"] : [way]);

/**
 * What is left to load around a node one way: `"more"` when the server may
 * hold neighbours the graph does not, `"capped"` when the node was walked but
 * the server left some out (too many to draw; asking again would say the same),
 * `null` when the graph holds them all.
 */
export type WalkState = "more" | "capped" | null;

/** The shape exploring needs: a root, nodes by key, and edges between them by key. */
export type ExplorableGraph = {
  root: string;
  nodes: Record<string, unknown>;
  edges: Record<string, { source: string; target: string }>;
};

/**
 * Which way each node is unfolded: what someone opened by clicking it. The
 * root starts unfolded both ways, so a canvas opens on it and its direct
 * neighbours.
 */
export type Unfolded = Readonly<Record<string, { up?: true; down?: true }>>;

export const rootUnfolded = (root: string): Unfolded => ({ [root]: { up: true, down: true } });

/** Unfold (`on`) or fold a node one way or both. The same object when nothing changes. */
export const setUnfolded = (unfolded: Unfolded, key: string, way: Way, on: boolean): Unfolded => {
  const current = unfolded[key] ?? {};
  const next = { ...current };
  for (const direction of directionsOf(way)) {
    if (on) next[direction] = true;
    else delete next[direction];
  }
  if (!!next.up === !!current.up && !!next.down === !!current.down) return unfolded;
  const { [key]: _old, ...rest } = unfolded;
  return next.up || next.down ? { ...rest, [key]: next } : rest;
};

/** The same nodes, unfolded the same ways. */
export const sameUnfolded = (a: Unfolded, b: Unfolded) => {
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => !!a[key]?.up === !!b[key]?.up && !!a[key]?.down === !!b[key]?.down)
  );
};

/**
 * What is unfolded, as a URL holds it: the nodes' keys, `.up` or `.down` after
 * one unfolded only that way (`dataset:1,dataset:4.down`). Everything folded is
 * the empty string, which is not the same as no parameter (the start).
 */
export const serializeUnfolded = (unfolded: Unfolded): string =>
  Object.entries(unfolded)
    .filter(([, way]) => way.up || way.down)
    .map(([key, way]) => (way.up && way.down ? key : `${key}.${way.up ? "up" : "down"}`))
    .join(",");

export const parseUnfolded = (raw: string): Unfolded => {
  let unfolded: Unfolded = {};
  for (const part of raw.split(",")) {
    const [, key, way] = /^(.+?)(?:\.(up|down))?$/.exec(part) ?? [];
    if (key) unfolded = setUnfolded(unfolded, key, (way as Direction | undefined) ?? "both", true);
  }
  return unfolded;
};

/** One side of a drawn node: how many of its neighbours that way are drawn and how many are folded away. */
export type SideView = { shown: number; hidden: number; unfolded: boolean };

export type Sides = Record<string, Record<Direction, SideView>>;

/**
 * The part of the graph that is unfolded: the root, and every node reached
 * from it by stepping through unfolded nodes the way they are unfolded. So
 * folding a node hides what it brought in, and what was unfolded beyond that,
 * unless another unfolded node reaches it too; and unfolding it again brings
 * that whole branch back as it was.
 *
 * Every loaded edge between two drawn nodes is drawn, whoever brought them in.
 * The graph comes back as the same kind of object, holding only what is drawn.
 */
export const exploreGraph = <G extends ExplorableGraph>(graph: G, unfolded: Unfolded): { graph: G; sides: Sides } => {
  const parents = new Map<string, string[]>();
  const children = new Map<string, string[]>();
  const link = (map: Map<string, string[]>, from: string, to: string) => {
    const list = map.get(from);
    if (list) {
      if (!list.includes(to)) list.push(to);
    } else map.set(from, [to]);
  };
  for (const edge of Object.values(graph.edges)) {
    if (!(edge.source in graph.nodes) || !(edge.target in graph.nodes)) continue;
    link(children, edge.source, edge.target);
    link(parents, edge.target, edge.source);
  }

  const reached = new Set<string>();
  const queue: string[] = [];
  const reach = (key: string) => {
    if (reached.has(key)) return;
    reached.add(key);
    queue.push(key);
  };
  if (graph.root in graph.nodes) reach(graph.root);
  while (queue.length > 0) {
    const key = queue.pop()!;
    if (unfolded[key]?.up) parents.get(key)?.forEach(reach);
    if (unfolded[key]?.down) children.get(key)?.forEach(reach);
  }

  const nodes: Record<string, unknown> = {};
  const sides: Sides = {};
  const side = (neighbours: string[] | undefined, open: boolean | undefined): SideView => {
    const shown = neighbours?.filter((key) => reached.has(key)).length ?? 0;
    return { shown, hidden: (neighbours?.length ?? 0) - shown, unfolded: !!open };
  };
  for (const key of reached) {
    nodes[key] = graph.nodes[key];
    sides[key] = {
      up: side(parents.get(key), unfolded[key]?.up),
      down: side(children.get(key), unfolded[key]?.down),
    };
  }

  const edges: Record<string, G["edges"][string]> = {};
  for (const [key, edge] of Object.entries(graph.edges)) {
    if (reached.has(edge.source) && reached.has(edge.target)) edges[key] = edge as G["edges"][string];
  }

  return { graph: { ...graph, nodes, edges }, sides };
};

/**
 * Whether two drawn graphs are the same picture: the same root, nodes and
 * edges, object for object. A click that unfolds nothing new (or a step that
 * only marked a node as walked) then keeps the previous graph, and the canvas
 * does not lay itself out again.
 */
export const sameGraph = (a: ExplorableGraph, b: ExplorableGraph) => {
  if (a.root !== b.root) return false;
  const same = <T,>(x: Record<string, T>, y: Record<string, T>) => {
    const keys = Object.keys(x);
    return keys.length === Object.keys(y).length && keys.every((key) => x[key] === y[key]);
  };
  return same(a.nodes, b.nodes) && same(a.edges, b.edges);
};

/**
 * Whether anything around a node is still to be had by unfolding it: a side
 * that is folded while it hides something, or that has more left to load.
 */
export const hidesAnything = (sides: Record<Direction, SideView> | undefined, walk: (direction: Direction) => WalkState) =>
  !!sides &&
  (["up", "down"] as const).some(
    (direction) => !sides[direction].unfolded && (sides[direction].hidden > 0 || walk(direction) === "more"),
  );

/**
 * What a node's side offers: fold it (it is unfolded and shows something),
 * unfold it (something there is folded away or not loaded yet), or only say
 * that the server left some out (`capped`: too many to draw). `count` is how
 * many it would fold or unfold, where known.
 */
export type SideControl = { action: "unfold" | "fold" | "capped"; count: number; capped: boolean } | null;

export const sideControl = (side: SideView | undefined, walk: WalkState): SideControl => {
  if (!side) return null;
  const capped = walk === "capped";
  if (side.unfolded && side.shown > 0) return { action: "fold", count: side.shown, capped };
  if (side.hidden > 0 || walk === "more") return { action: "unfold", count: side.hidden, capped };
  if (capped) return { action: "capped", count: 0, capped };
  return null;
};

/**
 * Several sides as one control, for a node drawn without sides of its own
 * (a circle has no left or right) or for several nodes drawn as one: it
 * unfolds while anything is left to unfold, and folds once all is shown.
 */
export const combineControls = (controls: SideControl[]): SideControl => {
  const present = controls.filter((control): control is NonNullable<SideControl> => control !== null);
  const capped = present.some((control) => control.capped);
  for (const action of ["unfold", "fold"] as const) {
    const these = present.filter((control) => control.action === action);
    if (these.length > 0) return { action, count: these.reduce((sum, control) => sum + control.count, 0), capped };
  }
  return capped ? { action: "capped", count: 0, capped } : null;
};

/**
 * How far each node is from the root, stepping along edges either way: what a
 * depth-bounded undirected walk (the coordinate graph's) reached each node at.
 */
export const distancesFrom = (graph: ExplorableGraph): Map<string, number> => {
  const neighbours = new Map<string, string[]>();
  for (const edge of Object.values(graph.edges)) {
    neighbours.set(edge.source, [...(neighbours.get(edge.source) ?? []), edge.target]);
    neighbours.set(edge.target, [...(neighbours.get(edge.target) ?? []), edge.source]);
  }
  const distance = new Map<string, number>();
  if (!(graph.root in graph.nodes)) return distance;
  distance.set(graph.root, 0);
  const queue = [graph.root];
  for (let index = 0; index < queue.length; index++) {
    const key = queue[index];
    for (const next of neighbours.get(key) ?? []) {
      if (distance.has(next) || !(next in graph.nodes)) continue;
      distance.set(next, distance.get(key)! + 1);
      queue.push(next);
    }
  }
  return distance;
};
