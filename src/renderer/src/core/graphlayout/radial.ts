import { GOLDEN_ANGLE, XY } from "./shared";

/**
 * A picture around one node: the root in the middle, and every other node on
 * a ring by how many steps it is from the root (either way along an edge).
 * Each node's subtree gets a wedge of its ring as wide as the leaves it holds,
 * so branches fan out without crossing. A ring is pushed out until its nodes
 * fit side by side; what the root does not reach sits on a ring of its own,
 * outside the rest.
 *
 * Plain geometry, no simulation. Positions are TOP-LEFT, like React Flow's.
 */
export const radialLayout = ({
  nodes,
  edges,
  root,
  ringGap = 200,
  nodeGap = 40,
}: {
  nodes: { id: string; width: number; height: number }[];
  edges: { source: string; target: string }[];
  root: string;
  ringGap?: number;
  nodeGap?: number;
}): Map<string, XY> => {
  const size = new Map(nodes.map((node) => [node.id, node]));
  const neighbours = new Map<string, string[]>(nodes.map((node) => [node.id, []]));
  for (const edge of edges) {
    if (!size.has(edge.source) || !size.has(edge.target) || edge.source === edge.target) continue;
    neighbours.get(edge.source)!.push(edge.target);
    neighbours.get(edge.target)!.push(edge.source);
  }

  // A breadth-first tree from the root: each node's ring, and its children.
  const ring = new Map<string, number>();
  const children = new Map<string, string[]>();
  const start = size.has(root) ? root : nodes[0]?.id;
  if (!start) return new Map();
  ring.set(start, 0);
  const order = [start];
  for (let q = 0; q < order.length; q++) {
    const id = order[q];
    for (const next of neighbours.get(id)!) {
      if (ring.has(next)) continue;
      ring.set(next, ring.get(id)! + 1);
      children.set(id, [...(children.get(id) ?? []), next]);
      order.push(next);
    }
  }

  const leaves = new Map<string, number>();
  for (const id of [...order].reverse()) {
    leaves.set(id, Math.max(1, (children.get(id) ?? []).reduce((sum, child) => sum + leaves.get(child)!, 0)));
  }

  // Each ring far enough out that its nodes fit around it.
  const extent = (id: string) => Math.max(size.get(id)!.width, size.get(id)!.height) + nodeGap;
  const rings = Math.max(0, ...ring.values());
  const radius: number[] = [0];
  for (let r = 1; r <= rings; r++) {
    const around = order.filter((id) => ring.get(id) === r).reduce((sum, id) => sum + extent(id), 0);
    radius[r] = Math.max(radius[r - 1] + ringGap, around / (2 * Math.PI));
  }

  const centre = new Map<string, XY>();
  const place = (id: string, from: number, to: number) => {
    const r = radius[ring.get(id)!];
    const angle = (from + to) / 2;
    centre.set(id, { x: Math.cos(angle) * r, y: Math.sin(angle) * r });
    let at = from;
    for (const child of children.get(id) ?? []) {
      const span = ((to - from) * leaves.get(child)!) / leaves.get(id)!;
      place(child, at, at + span);
      at += span;
    }
  };
  place(start, 0, 2 * Math.PI);

  // What the root does not reach: around the outside.
  const loose = nodes.filter((node) => !centre.has(node.id));
  const outer = (radius[rings] ?? 0) + ringGap * 1.5;
  loose.forEach((node, index) => {
    const angle = index * GOLDEN_ANGLE;
    const r = outer + Math.floor(index / 24) * ringGap;
    centre.set(node.id, { x: Math.cos(angle) * r, y: Math.sin(angle) * r });
  });

  return new Map(
    nodes.map((node) => {
      const at = centre.get(node.id)!;
      return [node.id, { x: at.x - node.width / 2, y: at.y - node.height / 2 }];
    }),
  );
};
