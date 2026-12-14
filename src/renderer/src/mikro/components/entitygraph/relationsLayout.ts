import { forceLayout } from "@/core/graphlayout";
import type { Picture } from "./pictures";

/**
 * The relations graph's layout: no axis and no layers, because nothing in it
 * happened before anything else. `core/graphlayout`'s force layout, as the
 * coordinate graph's, run to rest and WARM-started from what is on screen, so
 * an unfold only makes room for what it brought.
 *
 * Every node has one footprint (a circle drawn in a square), so one radius.
 */

type XY = { x: number; y: number };

/** The square every node is laid out in; the circle is drawn inside it. */
export const FOOTPRINT = 120;
export const CIRCLE = 88;

/** A part sits close to its whole; a relation is a longer, looser line, with room for its label. */
export const PART_SPRING = { length: FOOTPRINT * 1.35, strength: 0.8 };
export const RELATION_SPRING = { length: FOOTPRINT * 2.1, strength: 0.35 };

/**
 * Where each node goes, as CENTRES. The roots go first, so a cold start grows
 * out of them; `previous` holds the centres of what is on screen.
 */
export const relationsLayout = (picture: Picture, roots: readonly string[], previous?: Map<string, XY>): Map<string, XY> => {
  const ids = picture.nodes.map((node) => node.id);
  const first = ids.filter((id) => roots.includes(id));
  return forceLayout({
    nodes: [...first, ...ids.filter((id) => !roots.includes(id))].map((id) => ({ id, radius: (FOOTPRINT * 1.04) / 2 })),
    edges: picture.edges.map((edge) => ({
      source: edge.source,
      target: edge.target,
      ...(edge.style === "part" ? PART_SPRING : RELATION_SPRING),
    })),
    previous,
    charge: 900,
    range: RELATION_SPRING.length * 2.5,
  });
};
