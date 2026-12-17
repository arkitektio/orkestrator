import { forceSimulation, SimulationNodeDatum } from "d3-force";
import { seeded, XY } from "./shared";

/**
 * A picture with a direction (provenance, a dependency tree, a morphology),
 * laid out in layers: each node's layer is fixed by where it sits in the chain
 * (`layersOf`), so every edge runs one way (RIGHT: left to right; DOWN: top to
 * bottom), and d3-force only finds where in its layer each node sits: every
 * edge pulls its target level with the place it leaves from, and nodes in one
 * layer push each other apart. A final sweep makes sure no two nodes in a
 * layer overlap.
 *
 * WARM-started from `previous` (top-left positions of whatever is on screen):
 * a node already drawn starts where it is, a new one beside the node that
 * brought it in, so a change moves what is new and nudges the rest; nothing
 * new at all moves nothing. Deterministic and synchronous: a few ms for a few
 * hundred nodes.
 *
 * Positions are TOP-LEFT, like React Flow's.
 */
export type LayeredNode = {
  id: string;
  width: number;
  height: number;
  /**
   * Where edges come in, across the layer direction from the node's top
   * (RIGHT) or left (DOWN). Defaults to the middle.
   */
  inlet?: number;
  /** Where edges leave from, per source handle, measured the same way. Defaults to the middle. */
  ports?: Record<string, number>;
};
export type LayeredEdge = { source: string; target: string; sourceHandle?: string | null };

export type LayeredOptions = {
  direction?: "RIGHT" | "DOWN";
  /** Between two layers. */
  layerGap?: number;
  /** Between two nodes in one layer. */
  nodeGap?: number;
  previous?: Map<string, XY>;
  /**
   * Pull a node forward, next to what it leads to, where that shortens more
   * lines than it lengthens (`pullForward`): a second source of something
   * deep in the picture sits beside that thing's other sources, not back in
   * the first layer. Off by default.
   */
  pull?: boolean;
};

const COLD = { alpha: 1, ticks: 200 };
const WARM = { alpha: 0.4, ticks: 90 };

/**
 * Each node's layer: one further than its furthest parent (longest path), so
 * every edge runs one way. A cycle is broken where it closes, rather than
 * looping forever.
 */
export const layersOf = (ids: string[], edges: LayeredEdge[]): Map<string, number> => {
  const known = new Set(ids);
  const incoming = new Map(ids.map((id) => [id, 0]));
  const out = new Map<string, string[]>();
  for (const edge of edges) {
    if (!known.has(edge.source) || !known.has(edge.target) || edge.source === edge.target) continue;
    incoming.set(edge.target, incoming.get(edge.target)! + 1);
    out.set(edge.source, [...(out.get(edge.source) ?? []), edge.target]);
  }
  const layer = new Map<string, number>();
  const visit = (start: string[]) => {
    for (let q = 0; q < start.length; q++) {
      const id = start[q];
      for (const next of out.get(id) ?? []) {
        if (incoming.get(next)! <= 0) continue;
        layer.set(next, Math.max(layer.get(next) ?? 0, layer.get(id)! + 1));
        const left = incoming.get(next)! - 1;
        incoming.set(next, left);
        if (left === 0) start.push(next);
      }
    }
  };
  const sources = ids.filter((id) => incoming.get(id) === 0);
  for (const id of sources) layer.set(id, 0);
  visit(sources);
  // Whatever a cycle kept back: start it where its placed parents put it.
  for (const id of ids) {
    if (layer.has(id)) continue;
    layer.set(id, Math.max(0, ...[...layer].filter(([other]) => out.get(other)?.includes(id)).map(([, at]) => at + 1)));
    incoming.set(id, 0);
    visit([id]);
  }
  return layer;
};

/**
 * After `layersOf`: every node with at least as many lines out as in, and room
 * before its nearest child, moves up to just before that child. From the last
 * layer back, so a chain (a source and the label on its line) moves as one.
 * Every edge still runs one way: a node never passes its nearest child.
 */
export const pullForward = (layer: Map<string, number>, edges: LayeredEdge[]): Map<string, number> => {
  const pulled = new Map(layer);
  const out = new Map<string, string[]>();
  const ins = new Map<string, number>();
  for (const edge of edges) {
    if (!layer.has(edge.source) || !layer.has(edge.target) || edge.source === edge.target) continue;
    out.set(edge.source, [...(out.get(edge.source) ?? []), edge.target]);
    ins.set(edge.target, (ins.get(edge.target) ?? 0) + 1);
  }
  const order = [...layer.keys()].sort((a, b) => layer.get(b)! - layer.get(a)!);
  for (const id of order) {
    const children = out.get(id) ?? [];
    if (children.length === 0 || children.length < (ins.get(id) ?? 0)) continue;
    const nearest = Math.min(...children.map((child) => pulled.get(child)!)) - 1;
    if (nearest > pulled.get(id)!) pulled.set(id, nearest);
  }
  return pulled;
};

export const layeredLayout = ({
  nodes,
  edges,
  direction = "RIGHT",
  layerGap = 64,
  nodeGap = 20,
  previous = new Map(),
  pull = false,
}: { nodes: LayeredNode[]; edges: LayeredEdge[] } & LayeredOptions): Map<string, XY> => {
  if (nodes.length > 0 && nodes.every((node) => previous.has(node.id))) {
    return new Map(nodes.map((node) => [node.id, { ...previous.get(node.id)! }]));
  }
  const down = direction === "DOWN";
  // Worked in (along, across): along the layers, and across them.
  const along = (node: LayeredNode) => (down ? node.height : node.width);
  const across = (node: LayeredNode) => (down ? node.width : node.height);
  const toAxes = (at: XY) => (down ? { along: at.y, across: at.x } : { along: at.x, across: at.y });
  const inletOf = (node: LayeredNode) => node.inlet ?? across(node) / 2;
  const outletOf = (node: LayeredNode, handle: string | null | undefined) =>
    (handle ? node.ports?.[handle] : undefined) ?? across(node) / 2;

  const byId = new Map(nodes.map((node) => [node.id, node]));
  const links = edges.filter((edge) => byId.has(edge.source) && byId.has(edge.target) && edge.source !== edge.target);
  const longest = layersOf(
    nodes.map((node) => node.id),
    links,
  );
  const layer = pull ? pullForward(longest, links) : longest;
  const count = Math.max(0, ...layer.values()) + 1;
  const sizes = Array.from({ length: count }, () => 0);
  for (const node of nodes) sizes[layer.get(node.id)!] = Math.max(sizes[layer.get(node.id)!], along(node));
  const offset: number[] = [];
  sizes.reduce((at, size, index) => {
    offset[index] = at;
    return at + size + layerGap;
  }, 0);

  type SimNode = SimulationNodeDatum & { id: string; node: LayeredNode; layer: number; size: number; fresh: boolean };
  const sim: SimNode[] = nodes.map((node) => ({
    id: node.id,
    node,
    layer: layer.get(node.id)!,
    size: across(node),
    fresh: !previous.has(node.id),
    x: offset[layer.get(node.id)!],
    fx: offset[layer.get(node.id)!],
    y: previous.has(node.id) ? toAxes(previous.get(node.id)!).across : undefined,
  }));
  const at = new Map(sim.map((node) => [node.id, node]));

  // Start places across: on screen stays; new beside a placed neighbour; the
  // rest stacked in their layer.
  for (let pass = 0; pass < nodes.length; pass++) {
    let placed = false;
    for (const edge of links) {
      const source = at.get(edge.source)!;
      const target = at.get(edge.target)!;
      if (source.y !== undefined && target.y === undefined) {
        target.y = source.y + outletOf(source.node, edge.sourceHandle) - inletOf(target.node);
        placed = true;
      } else if (target.y !== undefined && source.y === undefined) {
        source.y = target.y + inletOf(target.node) - outletOf(source.node, edge.sourceHandle);
        placed = true;
      }
    }
    if (!placed) break;
  }
  const stackTop = new Map<number, number>();
  for (const node of sim) {
    if (node.y !== undefined) continue;
    const top = stackTop.get(node.layer) ?? 0;
    node.y = top;
    stackTop.set(node.layer, top + node.size + nodeGap);
  }

  const inLayers = () => {
    const list: SimNode[][] = Array.from({ length: count }, () => []);
    for (const node of sim) list[node.layer].push(node);
    for (const layerNodes of list) layerNodes.sort((a, b) => a.y! - b.y! || a.id.localeCompare(b.id));
    return list;
  };

  /** Every edge pulls its target level with the place it leaves from. */
  const align = (alpha: number) => {
    for (const edge of links) {
      const source = at.get(edge.source)!;
      const target = at.get(edge.target)!;
      const delta = source.y! + outletOf(source.node, edge.sourceHandle) - target.y! - inletOf(target.node);
      // What was on screen gives way less than what is new.
      const give = (node: SimNode) => (node.fresh ? 1 : 0.35);
      const share = give(target) / (give(target) + give(source));
      target.vy = (target.vy ?? 0) + delta * 0.25 * alpha * share;
      source.vy = (source.vy ?? 0) - delta * 0.25 * alpha * (1 - share);
    }
  };
  /** Nodes in one layer push apart where they overlap. */
  const separate = () => {
    for (const layerNodes of inLayers()) {
      for (let i = 1; i < layerNodes.length; i++) {
        const before = layerNodes[i - 1];
        const after = layerNodes[i];
        const overlap = before.y! + before.size + nodeGap - after.y!;
        if (overlap <= 0) continue;
        before.vy = (before.vy ?? 0) - overlap / 2;
        after.vy = (after.vy ?? 0) + overlap / 2;
      }
    }
  };

  const { alpha, ticks } = sim.some((node) => !node.fresh) ? WARM : COLD;
  forceSimulation(sim)
    .randomSource(seeded())
    .alpha(alpha)
    .alphaDecay(1 - Math.pow(0.001, 1 / ticks))
    .velocityDecay(0.5)
    .force("align", align)
    .force("separate", separate)
    .stop()
    .tick(ticks);

  // No overlap, ever: sweep each layer from one end to the other.
  for (const layerNodes of inLayers()) {
    for (let i = 1; i < layerNodes.length; i++) {
      const floor = layerNodes[i - 1].y! + layerNodes[i - 1].size + nodeGap;
      if (layerNodes[i].y! < floor) layerNodes[i].y = floor;
    }
  }
  return new Map(
    sim.map((node) => [node.id, down ? { x: node.y!, y: offset[node.layer] } : { x: offset[node.layer], y: node.y! }]),
  );
};
