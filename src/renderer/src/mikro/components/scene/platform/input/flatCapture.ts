import type * as THREE from "three";

/**
 * The flat view's pointer plane: where a pointer ray meets the slice being
 * drawn on, and the invisible quad that hears the press in the first place.
 * Shared by the annotation drawers (`features/annotations/drawGesture.ts`
 * re-exports it) and the mask designer (`features/maskDesign`).
 */

/** Rays closer to parallel than this never meet the plane usefully. */
const PARALLEL_EPSILON = 1e-8;

/**
 * Where the pointer ray meets the drawing plane `z = planeZ`, or null when the
 * ray is parallel to it or points away. Writes into `target` and allocates
 * nothing.
 *
 * This — not `event.point` — is the drawer's ground truth, for two reasons:
 *
 * 1. Under pointer capture R3F replays the *press-time* intersection, so
 *    `event.point` silently freezes the moment the ray stops hitting the
 *    plane — exactly when a drag leaves the shape. `event.ray` is recomputed
 *    from the live pointer on every event.
 * 2. The old code intersected the hit plane at z≈0.01 and then overwrote z with
 *    the slice's z. Under an orthographic top-down camera x/y don't depend on z
 *    so it looked fine; under a tilted perspective camera it is a parallax error
 *    proportional to the distance between the two planes.
 *
 * Scalar math rather than `THREE.Plane` so it stays allocation-free and testable
 * without constructing one.
 */
export function intersectDrawPlane(
  ray: THREE.Ray,
  planeZ: number,
  target: THREE.Vector3,
): THREE.Vector3 | null {
  const dz = ray.direction.z;
  if (Math.abs(dz) < PARALLEL_EPSILON) return null;

  const t = (planeZ - ray.origin.z) / dz;
  if (t < 0) return null;

  target.set(
    ray.origin.x + ray.direction.x * t,
    ray.origin.y + ray.direction.y * t,
    planeZ,
  );
  return target;
}

/**
 * How many views across a flat capture quad spans: a pan never outruns it
 * between two drawn frames, and it stays a finite quad.
 */
const FLAT_CAPTURE_VIEWS = 8;

/**
 * Lay a unit capture quad flat under the 2D camera at height `z`: centred on
 * where the camera looks, `FLAT_CAPTURE_VIEWS` views across and never smaller
 * than `minSpan`.
 *
 * A quad fixed at the origin is missable. Images are placed by their affine,
 * often at stage coordinates tens of thousands of µm out, and a click past the
 * quad's edge reaches no drawer at all: the double-click that should start a
 * shape does nothing. Following the camera, the ray cannot miss it. Every
 * consumer re-derives the point from `event.ray` (`intersectDrawPlane`), so
 * where the quad sits decides only whether the press is heard.
 */
export function placeFlatCapture(
  mesh: THREE.Object3D,
  camera: {
    position: THREE.Vector3;
    left?: number;
    right?: number;
    top?: number;
    bottom?: number;
    zoom?: number;
  },
  z: number,
  minSpan: number,
): void {
  mesh.position.set(camera.position.x, camera.position.y, z);
  mesh.quaternion.identity();
  mesh.scale.setScalar(flatCaptureSpan(camera, minSpan));
}

/** The side of `placeFlatCapture`'s quad, in world units. */
export function flatCaptureSpan(
  camera: { left?: number; right?: number; top?: number; bottom?: number; zoom?: number },
  minSpan: number,
): number {
  const zoom = camera.zoom && camera.zoom > 0 ? camera.zoom : 1;
  const width = Math.abs((camera.right ?? 0) - (camera.left ?? 0));
  const height = Math.abs((camera.top ?? 0) - (camera.bottom ?? 0));
  const view = Math.max(width, height) / zoom;
  return Number.isFinite(view) ? Math.max(minSpan, view * FLAT_CAPTURE_VIEWS) : minSpan;
}
