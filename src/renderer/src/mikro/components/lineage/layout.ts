import { layeredLayout } from "@/core/graphlayout";

/**
 * Fixed sizes, so React Flow draws every node and edge without measuring
 * anything and the layout gets the same boxes the nodes paint.
 */
export const DATA_NODE_SIZE = { width: 232, height: 52 } as const;
export const TASK_NODE_SIZE = { width: 208, height: 36 } as const;

/**
 * A data tile is its header (`DATA_NODE_SIZE.height`), then a `band` (an
 * array dataset's schematic, `SCHEMATIC_HEIGHT`; nothing for any other kind),
 * then one row per lens, each row a port. A "+N more" row closes a tile that
 * lists fewer lenses than it has.
 */
export const LENS_ROW_HEIGHT = 24;
export const LENS_ROWS_PADDING = 6;

/** The array schematic under an array dataset's header: the drawing, then one line of facts. */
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
  type: "data" | "task";
  height?: number;
  ports?: { handle: string; y: number }[];
};
export type LayoutEdge = { id: string; source: string; sourceHandle?: string; target: string };

type XY = { x: number; y: number };

/**
 * Left to right, in layers (`core/graphlayout`): provenance reads as a
 * direction, the file on the left and what came of it to the right. An edge
 * leaving a lens row pulls its target level with that row; edges come into a
 * tile at its header and into a task at its middle.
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
      node.type === "task"
        ? { id: node.id, ...TASK_NODE_SIZE }
        : {
            id: node.id,
            width: DATA_NODE_SIZE.width,
            height: node.height ?? DATA_NODE_SIZE.height,
            inlet: HEADER_CENTRE,
            ports: Object.fromEntries((node.ports ?? []).map((port) => [port.handle, port.y])),
          },
    ),
    edges,
    direction: "RIGHT",
    layerGap: 64,
    nodeGap: 20,
    previous,
  });

/** The same, as a promise, for callers written against the old asynchronous layout. */
export const layoutLineage = async (
  nodes: LayoutNode[],
  edges: LayoutEdge[],
  previous?: Map<string, XY>,
): Promise<Map<string, XY>> => layoutLineageSync(nodes, edges, previous);


/**
 * Where nodes go when the layout fails outright: data in columns by depth, tasks in a
 * column of their own. Overlapping edges, but every node visible and clickable,
 * which beats a canvas stuck on "Laying out…".
 */
export const fallbackPositions = (
  nodes: { id: string; type: "data" | "task"; depth?: number; height?: number }[],
): Map<string, { x: number; y: number }> => {
  const tops = new Map<number, number>();
  const positions = new Map<string, { x: number; y: number }>();
  const column = (depth: number) => depth * (DATA_NODE_SIZE.width + TASK_NODE_SIZE.width + 80);
  const lastColumn = Math.max(0, ...nodes.map((node) => node.depth ?? 0)) + 1;
  for (const node of nodes) {
    const depth = node.type === "task" ? lastColumn : (node.depth ?? 0);
    const top = tops.get(depth) ?? 0;
    const height = node.type === "task" ? TASK_NODE_SIZE.height : (node.height ?? DATA_NODE_SIZE.height);
    tops.set(depth, top + height + 24);
    positions.set(node.id, { x: column(depth), y: top });
  }
  return positions;
};
