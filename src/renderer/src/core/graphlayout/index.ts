/**
 * Laying out node-link pictures (React Flow canvases), on d3-force. Three
 * shapes, each deterministic and synchronous:
 *
 * - `layeredLayout`: a picture with a direction (provenance, dependencies, a
 *   tree), in layers, left to right or top to bottom.
 * - `forceLayout`: a web with no direction, as springs and repulsion.
 * - `radialLayout`: rings around one node.
 *
 * Layered and force start from what is on screen when given `previous`, so a
 * canvas that grows moves what is new and nudges the rest. Layered and radial
 * answer top-left positions; force answers centres.
 */
export { forceLayout, separateCircles, type ForceEdge, type ForceNode, type ForceOptions } from "./force";
export { layeredLayout, layersOf, pullForward, type LayeredEdge, type LayeredNode, type LayeredOptions } from "./layered";
export { radialLayout } from "./radial";
export { seeded, type XY } from "./shared";

/** React Flow nodes as the layouts want them: their size, measured if drawn, else what they declare. */
export const sizeOf = (
  node: { width?: number; height?: number; measured?: { width?: number; height?: number } },
  fallback = { width: 200, height: 100 },
) => ({
  width: node.measured?.width ?? node.width ?? fallback.width,
  height: node.measured?.height ?? node.height ?? fallback.height,
});
