import { Direction, Expansion, LineageState, walkState } from "./lineageGraph";

/**
 * Which way each node is unfolded: what someone opened by clicking it (or its
 * "+"). The root starts unfolded both ways, so the page opens on it and its
 * direct parents and children.
 *
 * A view, not data: folding hides, it never forgets. Everything loaded stays
 * in the `LineageState`, so unfolding again is instant.
 */
export type Unfolded = Readonly<Record<string, { up?: true; down?: true }>>;

export const rootUnfolded = (root: string): Unfolded => ({ [root]: { up: true, down: true } });

const directionsOf = (direction: Expansion["direction"]): Direction[] =>
  direction === "both" ? ["up", "down"] : [direction];

/** Unfold (`on`) or fold a node one way or both. The same object when nothing changes. */
export const setUnfolded = (
  unfolded: Unfolded,
  key: string,
  direction: Expansion["direction"],
  on: boolean,
): Unfolded => {
  const current = unfolded[key] ?? {};
  const next = { ...current };
  for (const way of directionsOf(direction)) {
    if (on) next[way] = true;
    else delete next[way];
  }
  if (!!next.up === !!current.up && !!next.down === !!current.down) return unfolded;
  const { [key]: _old, ...rest } = unfolded;
  return next.up || next.down ? { ...rest, [key]: next } : rest;
};

/** One side of a drawn node: how many of its neighbours that way are drawn and how many are folded away. */
export type SideView = { shown: number; hidden: number; unfolded: boolean };

export type Explored = {
  /** The graph as drawn: what the filters, the facets and `toFlow` see. */
  state: LineageState;
  /** Per drawn node, its parents (`up`) and children (`down`). */
  sides: Record<string, Record<Direction, SideView>>;
};

/**
 * The part of the graph that is unfolded: the root, and every node reached
 * from it by stepping through unfolded nodes the way they are unfolded. So
 * folding a node hides what it brought in, and what was unfolded beyond that,
 * unless another unfolded node reaches it too; and unfolding it again brings
 * that whole branch back as it was.
 *
 * Every loaded edge between two drawn nodes is drawn, whoever brought them in.
 */
export const exploreLineage = (state: LineageState, unfolded: Unfolded): Explored => {
  const parents = new Map<string, string[]>();
  const children = new Map<string, string[]>();
  const link = (map: Map<string, string[]>, from: string, to: string) => {
    const list = map.get(from);
    if (list) {
      if (!list.includes(to)) list.push(to);
    } else map.set(from, [to]);
  };
  for (const edge of Object.values(state.edges)) {
    if (!(edge.source in state.nodes) || !(edge.target in state.nodes)) continue;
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
  if (state.root in state.nodes) reach(state.root);
  while (queue.length > 0) {
    const key = queue.pop()!;
    if (unfolded[key]?.up) parents.get(key)?.forEach(reach);
    if (unfolded[key]?.down) children.get(key)?.forEach(reach);
  }

  const nodes: LineageState["nodes"] = {};
  const sides: Explored["sides"] = {};
  const side = (neighbours: string[] | undefined, open: boolean | undefined): SideView => {
    const shown = neighbours?.filter((key) => reached.has(key)).length ?? 0;
    return { shown, hidden: (neighbours?.length ?? 0) - shown, unfolded: !!open };
  };
  for (const key of reached) {
    nodes[key] = state.nodes[key];
    sides[key] = {
      up: side(parents.get(key), unfolded[key]?.up),
      down: side(children.get(key), unfolded[key]?.down),
    };
  }

  const edges: LineageState["edges"] = {};
  for (const [key, edge] of Object.entries(state.edges)) {
    if (reached.has(edge.source) && reached.has(edge.target)) edges[key] = edge;
  }

  return { state: { ...state, nodes, edges }, sides };
};

/**
 * Whether two drawn graphs are the same picture: the same nodes and edges,
 * object for object. A click that unfolds nothing new (or a step that only
 * marked a node as walked) then keeps the previous graph, and the canvas does
 * not lay itself out again.
 */
export const samePicture = (a: LineageState, b: LineageState) => {
  if (a.root !== b.root || a.truncated !== b.truncated) return false;
  const same = <T,>(x: Record<string, T>, y: Record<string, T>) => {
    const keys = Object.keys(x);
    return keys.length === Object.keys(y).length && keys.every((key) => x[key] === y[key]);
  };
  return same(a.nodes, b.nodes) && same(a.edges, b.edges);
};

/**
 * What a tile's side offers: fold it (it is unfolded and shows something),
 * unfold it (something there is folded away or not loaded yet), or only say
 * that the server left some out (`capped`: too many to draw). `count` is how
 * many it would fold or unfold, where known.
 */
export type SideControl = { action: "unfold" | "fold" | "capped"; count: number; capped: boolean } | null;

export const sideControl = (side: SideView | undefined, walk: ReturnType<typeof walkState>): SideControl => {
  if (!side) return null;
  const capped = walk === "capped";
  if (side.unfolded && side.shown > 0) return { action: "fold", count: side.shown, capped };
  if (side.hidden > 0 || walk === "more") return { action: "unfold", count: side.hidden, capped };
  if (capped) return { action: "capped", count: 0, capped };
  return null;
};
