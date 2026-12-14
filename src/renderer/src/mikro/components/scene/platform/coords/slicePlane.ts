import * as THREE from "three";

/**
 * The flat view's plane, `world z = currentZ`, seen from inside one layer.
 *
 * A 2D layer is drawn as ONE of its own slices (the slab path: a quad at lattice
 * z = k, the slice `currentZ` falls in). That is only the picture of the world
 * plane while the layer's slices are parallel to it: when the placement tilts the
 * stack (a sagittal scan in an axial scene, a registration with a rotation), the
 * slice is a tilted plane seen edge-on and `k` was read at one corner only. Such a
 * layer is OBLIQUE here, and is cut along the world plane instead: its 3D bricks
 * are sampled where the plane passes through them (`BrickPlaneLayer`'s oblique
 * branch, the planner's `slicePlane`).
 *
 * Everything here is in the layer's LATTICE (level-0 voxels, corner-anchored: the
 * frame `layer.affineMatrix` maps to world), and pure.
 */

export type Vec3 = [number, number, number];

/** The lattice points `p` with `normal · p = offset`. */
export type SlicePlane = { normal: Vec3; offset: number };

export type LatticeBox = { min: readonly number[]; max: readonly number[] };

/**
 * World z as a function of the lattice point: `row · p + translation`, the
 * affine's z row (Matrix4 elements are column-major).
 */
const zRowOf = (affine: THREE.Matrix4): { row: Vec3; translation: number } => {
  const e = affine.elements;
  return { row: [e[2], e[6], e[10]], translation: e[14] };
};

/** The world plane `z = worldZ` in a layer's lattice. */
export const slicePlaneOf = (affine: THREE.Matrix4, worldZ: number): SlicePlane => {
  const { row, translation } = zRowOf(affine);
  return { normal: row, offset: worldZ - translation };
};

/**
 * Whether one of the layer's own slices can stand in for the world plane: true
 * when, across the box's x/y extent, the plane drifts by half a slice or more
 * (or the slices do not cross world z at all). Below half a slice the slab path
 * shows the same voxels the cut would, so it keeps them.
 */
export const isObliqueToSlice = (affine: THREE.Matrix4, box: LatticeBox): boolean => {
  const { row } = zRowOf(affine);
  const dx = Math.max(0, box.max[0] - box.min[0]);
  const dy = Math.max(0, box.max[1] - box.min[1]);
  const drift = Math.abs(row[0]) * dx + Math.abs(row[1]) * dy;
  const sliceStep = Math.abs(row[2]);
  if (!(sliceStep > 1e-12)) return true;
  return drift >= 0.5 * sliceStep;
};

/** The extremes of `normal · p` over the box (a linear function peaks at corners). */
const projectedRange = (box: LatticeBox, normal: readonly number[]): [number, number] => {
  let lo = 0;
  let hi = 0;
  for (let axis = 0; axis < 3; axis++) {
    const n = normal[axis];
    const a = n * box.min[axis];
    const b = n * box.max[axis];
    lo += Math.min(a, b);
    hi += Math.max(a, b);
  }
  return [lo, hi];
};

/** World z the box spans, corner to corner. */
export const worldZRangeOfBox = (affine: THREE.Matrix4, box: LatticeBox): [number, number] => {
  const { row, translation } = zRowOf(affine);
  const [lo, hi] = projectedRange(box, row);
  return [lo + translation, hi + translation];
};

/**
 * The world z distance one voxel step moves along the axis most aligned with
 * world z: the oblique layer's share of the slider step (for a stack parallel to
 * the plane, its slice spacing exactly).
 */
export const sliceStepOf = (affine: THREE.Matrix4): number => {
  const { row } = zRowOf(affine);
  return Math.max(Math.abs(row[0]), Math.abs(row[1]), Math.abs(row[2]));
};

/**
 * Whether the plane passes through the box, `slack` lattice units included on
 * both sides. The planner's test: a brick the plane touches holds samples of it.
 */
export const boxTouchesPlane = (box: LatticeBox, plane: SlicePlane, slack = 0): boolean => {
  const [lo, hi] = projectedRange(box, plane.normal);
  const margin = slack * Math.hypot(plane.normal[0], plane.normal[1], plane.normal[2]);
  return lo <= plane.offset + margin && hi >= plane.offset - margin;
};

const BOX_EDGES: [number, number][] = [
  [0, 1], [2, 3], [4, 5], [6, 7], // along x
  [0, 2], [1, 3], [4, 6], [5, 7], // along y
  [0, 4], [1, 5], [2, 6], [3, 7], // along z
];

const cornerOf = (box: LatticeBox, index: number): Vec3 => [
  index & 1 ? box.max[0] : box.min[0],
  index & 2 ? box.max[1] : box.min[1],
  index & 4 ? box.max[2] : box.min[2],
];

const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * The plane's cut through the box: a convex polygon (3 to 6 corners) in winding
 * order, or `[]` when the plane misses the box or only grazes an edge. What the
 * oblique layer draws, and — as its bounding box — what the planner needs.
 */
export const boxPlanePolygon = (box: LatticeBox, plane: SlicePlane): Vec3[] => {
  const { normal, offset } = plane;
  const length = Math.hypot(normal[0], normal[1], normal[2]);
  if (!(length > 1e-12)) return [];
  const extent = Math.max(
    1,
    box.max[0] - box.min[0],
    box.max[1] - box.min[1],
    box.max[2] - box.min[2],
  );
  const epsilon = 1e-9 * extent;

  const corners = Array.from({ length: 8 }, (_, i) => cornerOf(box, i));
  const side = corners.map((corner) => (dot(normal, corner) - offset) / length);

  const points: Vec3[] = [];
  const push = (p: Vec3) => {
    if (points.some((q) => Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]) + Math.abs(q[2] - p[2]) <= epsilon)) {
      return;
    }
    points.push(p);
  };
  for (let i = 0; i < 8; i++) if (Math.abs(side[i]) <= epsilon) push(corners[i]);
  for (const [a, b] of BOX_EDGES) {
    const sa = side[a];
    const sb = side[b];
    if (Math.abs(sa) <= epsilon || Math.abs(sb) <= epsilon) continue;
    if ((sa < 0) === (sb < 0)) continue;
    const f = sa / (sa - sb);
    const ca = corners[a];
    const cb = corners[b];
    push([ca[0] + (cb[0] - ca[0]) * f, ca[1] + (cb[1] - ca[1]) * f, ca[2] + (cb[2] - ca[2]) * f]);
  }
  if (points.length < 3) return [];

  // Wind them around their centroid, in a basis of the plane.
  const n: Vec3 = [normal[0] / length, normal[1] / length, normal[2] / length];
  const helper: Vec3 = Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const u = new THREE.Vector3(...helper).cross(new THREE.Vector3(...n)).normalize();
  const v = new THREE.Vector3(...n).cross(u);
  const centroid = points.reduce<Vec3>(
    (sum, p) => [sum[0] + p[0] / points.length, sum[1] + p[1] / points.length, sum[2] + p[2] / points.length],
    [0, 0, 0],
  );
  const angle = (p: Vec3) => {
    const d: Vec3 = [p[0] - centroid[0], p[1] - centroid[1], p[2] - centroid[2]];
    return Math.atan2(dot(d, [v.x, v.y, v.z]), dot(d, [u.x, u.y, u.z]));
  };
  return points.sort((a, b) => angle(a) - angle(b));
};

/** The polygon's lattice bounding box, or null for an empty polygon. */
export const polygonBounds = (points: readonly Vec3[]): { min: Vec3; max: Vec3 } | null => {
  if (points.length === 0) return null;
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const p of points) {
    for (let axis = 0; axis < 3; axis++) {
      min[axis] = Math.min(min[axis], p[axis]);
      max[axis] = Math.max(max[axis], p[axis]);
    }
  }
  return { min, max };
};

/**
 * The polygon as a triangle fan, flat `[x, y, z, …]` positions: the oblique
 * layer's mesh, in lattice coordinates (its group wears the affine).
 */
export const polygonTriangles = (points: readonly Vec3[]): Float32Array => {
  if (points.length < 3) return new Float32Array(0);
  const out = new Float32Array((points.length - 2) * 9);
  let k = 0;
  for (let i = 1; i < points.length - 1; i++) {
    for (const p of [points[0], points[i], points[i + 1]]) {
      out[k++] = p[0];
      out[k++] = p[1];
      out[k++] = p[2];
    }
  }
  return out;
};

/**
 * One voxel along the screen's x and y, in the lattice: world x and y pulled back
 * through the affine and scaled to unit lattice length. Both lie in the plane (the
 * plane is `z = const`), so they are the label contour's neighbour steps on a cut.
 */
export const sliceAxesOf = (affine: THREE.Matrix4): [Vec3, Vec3] => {
  const inverse = affine.clone().invert();
  const along = (x: number, y: number): Vec3 => {
    // `transformDirection`: the linear part only, normalized.
    const d = new THREE.Vector3(x, y, 0).transformDirection(inverse);
    return [d.x, d.y, d.z];
  };
  return [along(1, 0), along(0, 1)];
};

/**
 * The base voxel under a point of a cut (group-local = lattice): the cell
 * `[k, k + 1)` holding it on every axis. A hit a rounding error past the box's
 * face still counts as on it; anything further is outside the layer (null).
 */
export const cutVoxelAt = (
  local: readonly number[],
  shape: readonly number[],
): Vec3 | null => {
  const voxel: Vec3 = [0, 0, 0];
  for (let axis = 0; axis < 3; axis++) {
    const size = shape[axis] ?? 0;
    const p = local[axis];
    if (!(size > 0) || !Number.isFinite(p) || p < -1e-3 || p > size + 1e-3) return null;
    voxel[axis] = Math.min(size - 1, Math.max(0, Math.floor(p)));
  }
  return voxel;
};
