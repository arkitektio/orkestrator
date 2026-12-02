import {
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceX,
  forceY,
  SimulationLinkDatum,
  SimulationNodeDatum,
} from "d3-force";
import { GOLDEN_ANGLE, mean, nearPairs, seeded, XY } from "./shared";

/**
 * A node-link picture with no direction to it (a web of registrations, an
 * ontology), laid out by d3-force and run to rest before anything is drawn.
 *
 * WARM-started from `previous` (the centres of whatever is on screen): a node
 * already drawn starts where it is, a new one beside the node that brought it
 * in, and what was drawn gives way less than what is new. So unfolding moves
 * what is new and nudges the rest aside, and nothing new at all (folding, a
 * redraw) moves nothing.
 *
 * - Springs along every edge, at the edge's own `length` and `strength`.
 * - Every node repels the others within `range` (Barnes–Hut, n log n a tick).
 * - Nodes collide as circles of their `radius`; a weak pull to the middle
 *   keeps an island near the rest.
 * - Then a hard separation pass: no two circles closer than their radii and
 *   `gap`, ever. The forces only approach that.
 *
 * Deterministic: start positions are computed, never random, and d3's own
 * randomness (it jiggles coincident points) is seeded. Positions are CENTRES.
 */
export type ForceNode = { id: string; radius: number };
export type ForceEdge = { source: string; target: string; length: number; strength: number };

export type ForceOptions = {
  /** How hard each node pushes the others away. */
  charge?: number;
  /** Beyond this, nodes do not push each other. */
  range?: number;
  /** Extra space between two circles, on top of their radii. */
  gap?: number;
};

const CENTERING = 0.02;
const VELOCITY_DECAY = 0.45;
const COLD = { alpha: 1, ticks: 150 };
const WARM = { alpha: 0.35, ticks: 60 };

export const forceLayout = ({
  nodes,
  edges,
  previous = new Map(),
  charge = 900,
  range = 500,
  gap = 0,
}: {
  /** The first one is the middle a cold start grows out of. */
  nodes: ForceNode[];
  edges: ForceEdge[];
  previous?: Map<string, XY>;
} & ForceOptions): Map<string, XY> => {
  const index = new Map(nodes.map((node, i) => [node.id, i]));
  const links = edges
    .map((edge) => ({ ...edge, a: index.get(edge.source), b: index.get(edge.target) }))
    .filter((link): link is typeof link & { a: number; b: number } => link.a !== undefined && link.b !== undefined && link.a !== link.b);

  const kept = nodes.filter((node) => previous.has(node.id));
  if (kept.length === nodes.length && nodes.length > 0) {
    return new Map(nodes.map((node) => [node.id, { ...previous.get(node.id)! }]));
  }

  const neighbours = nodes.map(() => [] as { other: number; length: number }[]);
  for (const link of links) {
    neighbours[link.a].push({ other: link.b, length: link.length });
    neighbours[link.b].push({ other: link.a, length: link.length });
  }

  // Start positions: what is on screen stays; a new node starts beside the
  // placed neighbour that brought it in, each at its own angle around it, so
  // no two start on the same point. Breadth first from what is placed.
  const at: (XY | undefined)[] = nodes.map((node) => (previous.has(node.id) ? { ...previous.get(node.id)! } : undefined));
  const fresh = at.map((p) => p === undefined);
  const spawned = new Map<number, number>();
  const spawn = (from: number, length: number): XY => {
    const count = spawned.get(from) ?? 0;
    spawned.set(from, count + 1);
    const angle = count * GOLDEN_ANGLE + from;
    const origin = at[from]!;
    return { x: origin.x + Math.cos(angle) * length, y: origin.y + Math.sin(angle) * length };
  };
  if (!at.some(Boolean) && nodes.length > 0) at[0] = { x: 0, y: 0 };
  const widest = Math.max(1, ...nodes.map((node) => node.radius * 2 + gap));
  let islands = 0;
  for (;;) {
    const queue = at.flatMap((p, i) => (p ? [i] : []));
    for (let q = 0; q < queue.length; q++) {
      const i = queue[q];
      for (const { other, length } of neighbours[i]) {
        if (at[other]) continue;
        at[other] = spawn(i, length);
        queue.push(other);
      }
    }
    const loose = at.findIndex((p) => !p);
    if (loose === -1) break;
    // An island nothing placed reaches: start it on a spiral around the rest.
    const placed = at.filter((p): p is XY => !!p);
    const centre = mean(placed);
    const radius = Math.sqrt(placed.length) * widest + range * 0.5 * (1 + islands);
    const angle = islands * GOLDEN_ANGLE;
    at[loose] = { x: centre.x + Math.cos(angle) * radius, y: centre.y + Math.sin(angle) * radius };
    islands++;
  }

  type SimNode = SimulationNodeDatum & { fresh: boolean; radius: number };
  const sim: SimNode[] = (at as XY[]).map((point, i) => ({ x: point.x, y: point.y, fresh: fresh[i], radius: nodes[i].radius }));
  const warm = kept.length > 0;
  const { alpha, ticks } = warm ? WARM : COLD;
  const centre = warm ? mean(kept.map((node) => previous.get(node.id)!)) : mean(sim as XY[]);

  // What was on screen gives way less than what is new: its pull is damped,
  // so new nodes find room and the old ones are only nudged aside.
  const give = (node: SimNode) => (node.fresh ? 1 : 0.3);
  forceSimulation(sim)
    .randomSource(seeded())
    .alpha(alpha)
    .alphaDecay(1 - Math.pow(0.001, 1 / ticks))
    .velocityDecay(VELOCITY_DECAY)
    .force(
      "link",
      forceLink<SimNode, SimulationLinkDatum<SimNode> & { length: number; strength: number }>(
        links.map((link) => ({ source: link.a, target: link.b, length: link.length, strength: link.strength })),
      )
        .distance((link) => link.length)
        .strength((link) => link.strength * Math.max(give(link.source as SimNode), give(link.target as SimNode))),
    )
    .force("charge", forceManyBody<SimNode>().strength((node) => -charge * give(node)).distanceMax(range).theta(1.2))
    .force("collide", forceCollide<SimNode>((node) => node.radius + gap / 2))
    .force("x", forceX<SimNode>(centre.x).strength(CENTERING))
    .force("y", forceY<SimNode>(centre.y).strength(CENTERING))
    .stop()
    .tick(ticks);

  const p: XY[] = sim.map((node) => ({ x: node.x!, y: node.y! }));
  separateCircles(p, nodes.map((node) => node.radius), gap);
  return new Map(nodes.map((node, i) => [node.id, p[i]]));
};

/** Push overlapping circles apart until none overlap: the promise the forces only approach. */
export const separateCircles = (p: XY[], radii: number[], gap: number) => {
  const cell = Math.max(1, ...radii) * 2 + gap;
  for (let round = 0; round < 200; round++) {
    let moved = false;
    nearPairs(p, cell, (i, j) => {
      const least = radii[i] + radii[j] + gap;
      let dx = p[j].x - p[i].x;
      let dy = p[j].y - p[i].y;
      let distance = Math.hypot(dx, dy);
      if (distance >= least) return;
      if (distance < 1e-6) {
        // Exactly on top of each other: part them along a fixed direction.
        dx = Math.cos(j * GOLDEN_ANGLE);
        dy = Math.sin(j * GOLDEN_ANGLE);
        distance = 1;
      }
      const overlap = (least - distance) / 2 + 0.5;
      p[j].x += (dx / distance) * overlap;
      p[j].y += (dy / distance) * overlap;
      p[i].x -= (dx / distance) * overlap;
      p[i].y -= (dy / distance) * overlap;
      moved = true;
    });
    if (!moved) return;
  }
};
