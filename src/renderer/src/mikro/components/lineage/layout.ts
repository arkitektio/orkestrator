import { layeredLayout } from "@/core/graphlayout";

/**
 * Fixed sizes, so React Flow draws every node and edge without measuring
 * anything and the layout gets the same boxes the nodes paint.
 */
export const DATA_NODE_SIZE = { width: 232, height: 52 } as const;
/** The room a line's label takes: its word, and what did it below. */
export const LABEL_SIZE = { width: 176, height: 38 } as const;
/** Where the line runs through it, from its top: level with the word. */
export const LABEL_LINE_Y = 10;

/**
 * A data tile is its header (`DATA_NODE_SIZE.height`), then a `band` (its
 * scene's picture where there is one, an array dataset's facts line, and its
 * schematic when the tile is unfolded and has no picture),
 * then one row per lens, each row a port. A "+N more" row closes a tile that
 * lists fewer lenses than it has.
 */
export const LENS_ROW_HEIGHT = 24;
export const LENS_ROWS_PADDING = 6;

/**
 * The array schematic under an array dataset's header: the drawing, then one
 * line of facts. Folded, without a picture, a tile shows only the line (`SCHEMATIC_CAPTION_HEIGHT`).
 */
export const SCHEMATIC_DRAWING_HEIGHT = 92;
export const SCHEMATIC_CAPTION_HEIGHT = 18;
export const SCHEMATIC_HEIGHT = SCHEMATIC_DRAWING_HEIGHT + SCHEMATIC_CAPTION_HEIGHT;

export const dataNodeHeight = (rows: number, more: boolean, band = 0) =>
  DATA_NODE_SIZE.height + band + (rows + (more ? 1 : 0)) * LENS_ROW_HEIGHT + (rows > 0 ? LENS_ROWS_PADDING : 0);

/** The vertical centre of a tile's header: where its own in- and out-handle sit. */
export const HEADER_CENTRE = DATA_NODE_SIZE.height / 2;

/** The vertical centre of lens row `index`, measured from the tile's top, below a `band` that tall. */
export const lensRowCentre = (index: number, band = 0) =>
  DATA_NODE_SIZE.height + band + index * LENS_ROW_HEIGHT + LENS_ROW_HEIGHT / 2;

/**
 * A data node says how tall it is and where its out-ports are (handle id and
 * y, from `lensRowCentre` / `HEADER_CENTRE`), so an edge leaving a lens row
 * pulls its target level with that row rather than with the tile's header.
 */
export type LayoutNode = {
  id: string;
  type: "data" | "label";
  height?: number;
  ports?: { handle: string; y: number }[];
};
export type LayoutEdge = { id: string; source: string; sourceHandle?: string; target: string };

type XY = { x: number; y: number };

const LINE_OUT = "line";

/**
 * A line from a tile to a tile through its label (`label`: its top-left):
 * curving in, straight along the word, and curving out.
 */
export const pathThrough = (from: XY, label: XY, to: XY): string => {
  const y = label.y + LABEL_LINE_Y;
  const [left, right] = [label.x, label.x + LABEL_SIZE.width];
  const pull = (distance: number) => Math.max(16, Math.abs(distance) / 2);
  const [a, b] = [pull(left - from.x), pull(to.x - right)];
  return `M${from.x},${from.y} C${from.x + a},${from.y} ${left - a},${y} ${left},${y} L${right},${y} C${right + b},${y} ${to.x - b},${to.y} ${to.x},${to.y}`;
};

/**
 * Left to right, in layers (`core/graphlayout`): provenance reads as a
 * direction, the file on the left and what came of it to the right. An edge
 * leaving a lens row pulls its target level with that row; edges come into a
 * tile at its header and run through a label level with its word. A label is
 * laid out like a tile, so no two of them ever overlap.
 *
 * Warm-started from `previous` (where every node is on screen, top-left), so
 * unfolding moves what is new and nudges the rest; folding moves nothing. A few
 * ms for a typical graph, on the main thread.
 */
export const layoutLineageSync = (
  nodes: LayoutNode[],
  edges: LayoutEdge[],
  previous: Map<string, XY> = new Map(),
): Map<string, XY> =>
  layeredLayout({
    nodes: nodes.map((node) =>
      node.type === "label"
        ? { id: node.id, ...LABEL_SIZE, inlet: LABEL_LINE_Y, ports: { [LINE_OUT]: LABEL_LINE_Y } }
        : {
            id: node.id,
            width: DATA_NODE_SIZE.width,
            height: node.height ?? DATA_NODE_SIZE.height,
            inlet: HEADER_CENTRE,
            ports: Object.fromEntries((node.ports ?? []).map((port) => [port.handle, port.y])),
          },
    ),
    // A line leaves its label where it came in, level with the word.
    edges: edges.map((edge) => (edge.sourceHandle ? edge : { ...edge, sourceHandle: LINE_OUT })),
    direction: "RIGHT",
    layerGap: 64,
    nodeGap: 20,
    previous,
    // A second source of something sits beside its other sources, not back at the start.
    pull: true,
  });

/** The same, as a promise, for callers written against the old asynchronous layout. */
export const layoutLineage = async (
  nodes: LayoutNode[],
  edges: LayoutEdge[],
  previous?: Map<string, XY>,
): Promise<Map<string, XY>> => layoutLineageSync(nodes, edges, previous);


/**
 * Where nodes go when the layout fails outright: data in columns by depth, labels in a
 * column of their own. Overlapping edges, but every node visible and clickable,
 * which beats a canvas stuck on "Laying out…".
 */
export const fallbackPositions = (
  nodes: { id: string; type: LayoutNode["type"]; depth?: number; height?: number }[],
): Map<string, { x: number; y: number }> => {
  const tops = new Map<number, number>();
  const positions = new Map<string, { x: number; y: number }>();
  const column = (depth: number) => depth * (DATA_NODE_SIZE.width + LABEL_SIZE.width + 80);
  const lastColumn = Math.max(0, ...nodes.map((node) => node.depth ?? 0)) + 1;
  for (const node of nodes) {
    const depth = node.type === "data" ? (node.depth ?? 0) : lastColumn;
    const top = tops.get(depth) ?? 0;
    const height = node.type === "data" ? (node.height ?? DATA_NODE_SIZE.height) : LABEL_SIZE.height;
    tops.set(depth, top + height + 24);
    positions.set(node.id, { x: column(depth), y: top });
  }
  return positions;
};
