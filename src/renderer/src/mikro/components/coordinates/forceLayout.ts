import { forceLayout as layoutForces, type ForceEdge } from "@/core/graphlayout";
import { DESIRED_EDGE_LENGTH, NODE_DIAMETER } from "./nodeSize";

export type { ForceEdge };

/**
 * The coordinate graph's layout: `core/graphlayout`'s force layout, run to
 * rest before anything is drawn and WARM-started from the positions on screen.
 *
 * Why not ELK's stress layout any more: stress solves the whole picture again
 * from scratch (all-pairs shortest paths, then O(n²) per iteration), so every
 * unfold reshuffled every space and cost seconds past a hundred nodes. Here a
 * space already drawn starts where it is, a new one starts next to the space
 * that brought it in, and the forces only have to make room: the new ones
 * push their neighbours aside a little and everything else stays put. Unfolding
 * costs what the new nodes cost, not what the graph costs.
 *
 * Every node has the same footprint (nodeSize.ts), so one radius for all.
 */

type XY = { x: number; y: number };

/** A spring per transformation, and a short stiff one per residency. */
export const TRANSFORMATION_SPRING = { length: DESIRED_EDGE_LENGTH, strength: 0.5 };
export const RESIDENCY_SPRING = { length: NODE_DIAMETER * 1.15, strength: 1 };

/** Centre to centre: footprints never closer than this (a small margin over one diameter). */
export const MIN_GAP = NODE_DIAMETER * 1.08;

/**
 * Where each node goes, as CENTRES. `nodes` lists the root first: on a cold
 * start it is the middle the rest grows out of. `previous` holds the centres of
 * whatever is on screen; with any of them, the run is warm.
 */
export const forceLayout = ({
  nodes,
  edges,
  previous,
}: {
  nodes: string[];
  edges: ForceEdge[];
  previous?: Map<string, XY>;
}): Map<string, XY> =>
  layoutForces({
    nodes: nodes.map((id) => ({ id, radius: MIN_GAP / 2 })),
    edges,
    previous,
    charge: 900,
    range: DESIRED_EDGE_LENGTH * 2.5,
  });
