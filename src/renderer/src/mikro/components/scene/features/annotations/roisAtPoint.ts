import * as THREE from "three";

import { AnnotationKind, type SceneAnnotationFragment } from "@/mikro/api/graphql";
import { getAnnotationSelectionPoints } from "./annotationBounds";
import type { RoiSelectionState, VisibleRoi } from "./roiSelectionStore";

/**
 * Every shape the scene shows AT a world point — not only the topmost one the
 * pointer happens to raycast, which is all a click on the canvas can reach.
 * The probe menu (`features/probe/menu/ProbeFloat`) lists them, so a shape
 * under another one is one row away instead of unreachable.
 *
 * Pure and store-free, over what the annotation layers already publish
 * (`roiSelectionStore.visibleRois`): in 2D that set is already the slice on
 * screen, so only x/y are tested (`z: null`); in 3D the point must also lie
 * within the shape's z extent.
 *
 * Tested in WORLD units against the shape's own outline, placed exactly as
 * the layer placed it (`getAnnotationSelectionPoints` through the layer's
 * matrix, the `getWorldExtent` pass):
 * - closed shapes (rectangle, ellipse, circle, polygon, and the footprint of a
 *   sphere or ellipsoid): inside the ring, or within `tolerance` of its edge;
 * - a cube: its box;
 * - lines and paths: within `tolerance` of a segment;
 * - points and point sets: within `tolerance` of a point.
 * `tolerance` is a few screen pixels in world units: a stroke is a hair wide
 * and a point a dot, and both must still be hittable.
 *
 * Ordered most specific first: the shape under the pointer (`hoveredId`),
 * then by the area of its box, smallest first — a nucleus before the cell
 * around it before the region around both.
 */
export const roisAtPoint = (
  visibleRois: RoiSelectionState["visibleRois"],
  point: { x: number; y: number; z: number | null },
  tolerance: number,
  hoveredId: string | null = null,
): VisibleRoi[] => {
  const hits: VisibleRoi[] = [];
  for (const layerId in visibleRois) {
    for (const roi of visibleRois[layerId].values()) {
      if (roiContains(roi, point, tolerance)) hits.push(roi);
    }
  }
  const area = (roi: VisibleRoi) =>
    (roi.bounds.maxX - roi.bounds.minX) * (roi.bounds.maxY - roi.bounds.minY);
  return hits.sort((a, b) => {
    if (a.id === hoveredId) return -1;
    if (b.id === hoveredId) return 1;
    return area(a) - area(b);
  });
};

const CLOSED_KINDS = new Set<AnnotationKind>([
  AnnotationKind.Rectangle,
  AnnotationKind.Ellipse,
  AnnotationKind.Circle,
  AnnotationKind.Polygon,
  AnnotationKind.Sphere,
  AnnotationKind.Ellipsoid,
]);

/** How many points `getAnnotationSelectionPoints` puts in ONE ring of a kind
 * (a 3D box or ellipse carries a second ring at its far z), or null for "all". */
const ringLength = (kind: AnnotationKind): number | null => {
  switch (kind) {
    case AnnotationKind.Rectangle:
      return 4;
    case AnnotationKind.Ellipse:
    case AnnotationKind.Circle:
    case AnnotationKind.Sphere:
    case AnnotationKind.Ellipsoid:
      return 24; // `getEllipsisPoints`' default segments
    default:
      return null;
  }
};

export const roiContains = (
  roi: VisibleRoi,
  point: { x: number; y: number; z: number | null },
  tolerance: number,
): boolean => {
  const { bounds, zSpan } = roi;
  // The box first: most shapes are nowhere near the point.
  if (
    point.x < bounds.minX - tolerance ||
    point.x > bounds.maxX + tolerance ||
    point.y < bounds.minY - tolerance ||
    point.y > bounds.maxY + tolerance
  ) {
    return false;
  }
  if (point.z !== null && (point.z < zSpan.min - tolerance || point.z > zSpan.max + tolerance)) {
    return false;
  }
  // No placement to read the outline through: the box is the answer.
  if (!roi.toWorld || roi.kind === AnnotationKind.Cube) return true;

  const world = worldPoints(roi, roi.toWorld);
  if (world.length === 0) return true;

  if (CLOSED_KINDS.has(roi.kind)) {
    const length = ringLength(roi.kind);
    const ring = length === null ? world : world.slice(0, length);
    if (ring.length < 3) return nearPoints(ring, point, tolerance);
    return insideRing(ring, point) || nearPolyline(ring, point, tolerance, true);
  }
  if (roi.kind === AnnotationKind.Line || roi.kind === AnnotationKind.Path) {
    return world.length === 1 ? nearPoints(world, point, tolerance) : nearPolyline(world, point, tolerance, false);
  }
  // A point, a point set: no connectivity, only the marks themselves.
  return nearPoints(world, point, tolerance);
};

type XY = readonly [number, number];

const SCRATCH = new THREE.Vector3();

/** The round kinds are stored as their box's corners, like an ellipse: read
 * them as one, or the outline would be those two corners. */
const outlineKind = (kind: AnnotationKind): AnnotationKind =>
  kind === AnnotationKind.Circle || kind === AnnotationKind.Sphere || kind === AnnotationKind.Ellipsoid
    ? AnnotationKind.Ellipse
    : kind;

/** The shape's points in world x/y, through its layer's matrix. */
const worldPoints = (roi: VisibleRoi, toWorld: THREE.Matrix4): XY[] =>
  getAnnotationSelectionPoints(
    { kind: outlineKind(roi.kind), vectors: roi.vectors } as Pick<
      SceneAnnotationFragment,
      "kind" | "vectors"
    > as SceneAnnotationFragment,
    false,
  ).map(([x, y, z]) => {
    SCRATCH.set(x, y, z).applyMatrix4(toWorld);
    return [SCRATCH.x, SCRATCH.y] as const;
  });

/** Even-odd ray cast, in x/y. */
const insideRing = (ring: readonly XY[], point: { x: number; y: number }): boolean => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > point.y !== yj > point.y && point.x < ((xj - xi) * (point.y - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
};

const segmentDistance = (a: XY, b: XY, point: { x: number; y: number }): number => {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lengthSq = dx * dx + dy * dy;
  const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((point.x - a[0]) * dx + (point.y - a[1]) * dy) / lengthSq));
  return Math.hypot(point.x - (a[0] + t * dx), point.y - (a[1] + t * dy));
};

const nearPolyline = (
  points: readonly XY[],
  point: { x: number; y: number },
  tolerance: number,
  closed: boolean,
): boolean => {
  const last = closed ? points.length : points.length - 1;
  for (let i = 0; i < last; i += 1) {
    if (segmentDistance(points[i], points[(i + 1) % points.length], point) <= tolerance) return true;
  }
  return false;
};

const nearPoints = (points: readonly XY[], point: { x: number; y: number }, tolerance: number): boolean =>
  points.some(([x, y]) => Math.hypot(point.x - x, point.y - y) <= tolerance);
