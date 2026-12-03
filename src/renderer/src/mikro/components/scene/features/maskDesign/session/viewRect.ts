import * as THREE from "three";

import type { PlaneRect } from "./maskEditor";
import type { PlaneFrame } from "./planeMapping";

export const ZOOM_IN_MESSAGE = "Zoom in to edit: this view takes in more of the mask than is loaded at once.";

const corner = new THREE.Vector3();

/**
 * The part of the plane the view shows, in level-0 lattice x / y: the four
 * corners of the camera's view unprojected and taken through the layer's
 * inverse affine, grown by `margin` of its size on every side. Null when the
 * camera does not look at the plane (no finite corners).
 */
export const viewRect = (
  camera: THREE.Camera,
  frame: PlaneFrame,
  margin = 0,
): PlaneRect | null => {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ] as const) {
    corner.set(x, y, 0).unproject(camera).applyMatrix4(frame.worldToLattice);
    if (!Number.isFinite(corner.x) || !Number.isFinite(corner.y)) return null;
    minX = Math.min(minX, corner.x);
    minY = Math.min(minY, corner.y);
    maxX = Math.max(maxX, corner.x);
    maxY = Math.max(maxY, corner.y);
  }
  const padX = (maxX - minX) * margin;
  const padY = (maxY - minY) * margin;
  return { minX: minX - padX, minY: minY - padY, maxX: maxX + padX, maxY: maxY + padY };
};
