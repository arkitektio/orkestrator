import * as THREE from "three";

import { isObliqueToSlice } from "../../../platform/coords/slicePlane";
import { chunkKey } from "../grid/chunks";
import type { MaskEditor, MaskPlane, PlaneRect } from "./maskEditor";
import type { PlaneFrame } from "./planeMapping";

/**
 * The brush, the ball and the lasso in the WORLD, whatever the mask's affine:
 * which voxels of the mask a gesture on the flat view covers.
 *
 * The plane tools used to work in the lattice of one slice: a disc of
 * `radius` voxels around the pointer's lattice point, on the slice read at the
 * world origin. That is right for a stack whose voxels are square and whose
 * slices lie flat in the view. A sheared affine turns that disc into a slanted
 * ellipse on screen, a ball through the slices into a leaning column, and on
 * a stack tilted against the view (`isObliqueToSlice`: the flat view cuts it,
 * see `platform/coords/slicePlane.ts`) the slice painted is not the one shown
 * away from the origin.
 *
 * Here every test is on a voxel's CENTRE in world coordinates: the brush is a
 * disc on the view's plane (`world z = viewZ`), round in the world; the ball
 * is round in the world; the lasso is the polygon drawn on screen. Which
 * voxels the plane passes through:
 *
 * - a stack parallel to the view: the slice on screen (`slice`), as the flat
 *   view draws it (the slab path) — exactly what was painted before;
 * - an oblique stack: every voxel the plane passes through (its box reaches
 *   across `viewZ`), which is what the cut shows.
 *
 * Lattice slots: 0, 1, 2 are the frame's x, y and z grid axes, the columns of
 * `latticeToWorld`. A flat image (no z axis) has one slice, `k = 0`.
 */

export type XY = readonly [number, number];

export type CutShape =
  /** On the plane: voxels whose centre is within `radius` (world) of the segment `a`–`b`. */
  | { kind: "capsule"; a: XY; b: XY; radius: number }
  /** Through the slices: voxels whose centre is within `radius` (world, in 3D) of `a`–`b` on the plane. */
  | { kind: "ball"; a: XY; b: XY; radius: number }
  /** On the plane: voxels whose centre lies inside the closed polygon (even-odd). */
  | { kind: "polygon"; points: readonly XY[] };

export type LatticeBounds = { min: [number, number, number]; max: [number, number, number] };

/** The extent of the frame's three drawn slots, in voxels (1 along z for a flat image). */
export const latticeShapeOf = (frame: PlaneFrame): [number, number, number] => {
  const shape = frame.grid.levels[0].shape;
  return [shape[frame.xAxis], shape[frame.yAxis], frame.zAxis === null ? 1 : shape[frame.zAxis]];
};

/** Whether the flat view cuts this mask rather than showing one of its slices. */
export const isFrameOblique = (frame: PlaneFrame): boolean => {
  if (frame.zAxis === null) return false;
  const shape = latticeShapeOf(frame);
  if (shape[2] <= 1) return false;
  return isObliqueToSlice(frame.latticeToWorld, { min: [0, 0, 0], max: shape });
};

/** World z as a linear function of the lattice point: the affine's z row. */
const zRow = (frame: PlaneFrame): [number, number, number, number] => {
  const e = frame.latticeToWorld.elements;
  return [e[2], e[6], e[10], e[14]];
};

/** Half the world-z depth of one voxel: how far from the plane a voxel's centre may be and still be cut. */
const halfDepth = (frame: PlaneFrame): number => {
  const [a, b, c] = zRow(frame);
  return (Math.abs(a) + Math.abs(b) + Math.abs(c)) / 2;
};

/** The lattice slot most aligned with world z: the one the view steps through. */
const depthSlotOf = (frame: PlaneFrame): number => {
  if (frame.zAxis === null) return 2;
  const [a, b, c] = zRow(frame);
  const abs = [Math.abs(a), Math.abs(b), Math.abs(c)];
  return abs[0] > abs[1] && abs[0] > abs[2] ? 0 : abs[1] > abs[2] ? 1 : 2;
};

/**
 * One voxel's size across the view, in world units: the shorter of the two
 * lattice steps that run along the screen. What a brush radius in voxels is
 * measured in, so a 10-voxel brush covers ten of the voxels on screen.
 */
export const inPlaneVoxelSize = (frame: PlaneFrame): number => {
  const e = frame.latticeToWorld.elements;
  const lengths = [0, 1, 2].map((slot) => Math.hypot(e[slot * 4], e[slot * 4 + 1], e[slot * 4 + 2]));
  const depth = depthSlotOf(frame);
  const across = [0, 1, 2].filter((slot) => slot !== depth).map((slot) => lengths[slot]).filter((value) => value > 0);
  return across.length > 0 ? Math.min(...across) : 1;
};

/** A brush of `radius` voxels as a world radius on the view. */
export const brushWorldRadius = (frame: PlaneFrame, radius: number): number =>
  Math.max(0, radius) * inPlaneVoxelSize(frame);

/** The lattice voxel a world point lies in, or null outside the mask. */
export const voxelAtWorld = (frame: PlaneFrame, world: THREE.Vector3): [number, number, number] | null => {
  const local = world.clone().applyMatrix4(frame.worldToLattice);
  const shape = latticeShapeOf(frame);
  const voxel: [number, number, number] = [Math.floor(local.x), Math.floor(local.y), frame.zAxis === null ? 0 : Math.floor(local.z)];
  return voxel.every((value, slot) => value >= 0 && value < shape[slot]) ? voxel : null;
};

/** The world box a shape reaches, x and y from its points, z around the view. */
const worldBoxOf = (frame: PlaneFrame, viewZ: number, shape: CutShape) => {
  const points = shape.kind === "polygon" ? shape.points : [shape.a, shape.b];
  const pad = shape.kind === "polygon" ? 0 : shape.radius;
  const depth = shape.kind === "ball" ? shape.radius : halfDepth(frame);
  return {
    minX: Math.min(...points.map((p) => p[0])) - pad,
    maxX: Math.max(...points.map((p) => p[0])) + pad,
    minY: Math.min(...points.map((p) => p[1])) - pad,
    maxY: Math.max(...points.map((p) => p[1])) + pad,
    minZ: viewZ - depth,
    maxZ: viewZ + depth,
  };
};

const corner = new THREE.Vector3();

/**
 * The lattice voxels a shape can reach, a voxel of margin around, clamped to
 * the mask; null where it misses the mask. `slice` pins z (a stack parallel to
 * the view, a flat image) unless the shape is a ball.
 */
export const cutBounds = (frame: PlaneFrame, viewZ: number, shape: CutShape, slice: number | null): LatticeBounds | null => {
  const box = worldBoxOf(frame, viewZ, shape);
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let c = 0; c < 8; c++) {
    corner
      .set(c & 1 ? box.maxX : box.minX, c & 2 ? box.maxY : box.minY, c & 4 ? box.maxZ : box.minZ)
      .applyMatrix4(frame.worldToLattice);
    const values = [corner.x, corner.y, corner.z];
    for (let slot = 0; slot < 3; slot++) {
      min[slot] = Math.min(min[slot], values[slot]);
      max[slot] = Math.max(max[slot], values[slot]);
    }
  }
  const shapeOf = latticeShapeOf(frame);
  const out: LatticeBounds = { min: [0, 0, 0], max: [0, 0, 0] };
  for (let slot = 0; slot < 3; slot++) {
    if (!Number.isFinite(min[slot]) || !Number.isFinite(max[slot])) return null;
    out.min[slot] = Math.max(0, Math.floor(min[slot]) - 1);
    out.max[slot] = Math.min(shapeOf[slot] - 1, Math.ceil(max[slot]) + 1);
    if (out.max[slot] < out.min[slot]) return null;
  }
  if (frame.zAxis === null) {
    out.min[2] = 0;
    out.max[2] = 0;
  } else if (slice !== null && shape.kind !== "ball") {
    if (slice < 0 || slice >= shapeOf[2]) return null;
    out.min[2] = slice;
    out.max[2] = slice;
  }
  return out;
};

const insidePolygon = (points: readonly XY[], x: number, y: number): boolean => {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];
    if (yi > y !== yj > y && x < xi + ((y - yi) / (yj - yi)) * (xj - xi)) inside = !inside;
  }
  return inside;
};

/** Squared distance from `(x, y, z)` to the segment `a`–`b` at height `h`. */
const segmentDistanceSq = (a: XY, b: XY, h: number, x: number, y: number, z: number): number => {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lengthSq = dx * dx + dy * dy;
  let t = lengthSq > 0 ? ((x - a[0]) * dx + (y - a[1]) * dy) / lengthSq : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const ex = x - (a[0] + t * dx);
  const ey = y - (a[1] + t * dy);
  const ez = z - h;
  return ex * ex + ey * ey + ez * ez;
};

export type VoxelVisit = (i: number, j: number, k: number) => void;

/**
 * Every voxel of the mask the shape covers on the view at `viewZ`, once each.
 * `slice` is the slice on screen for a stack parallel to the view (the flat
 * view's slab, `planeOnSlice`), null for an oblique one: then the plane's own
 * cut decides. A brush or ball always covers the voxel under its end `b`, so
 * the smallest brush still paints one voxel.
 */
export const cutVoxels = (frame: PlaneFrame, viewZ: number, shape: CutShape, slice: number | null, visit: VoxelVisit): void => {
  const bounds = cutBounds(frame, viewZ, shape, slice);
  if (!bounds) return;
  const e = frame.latticeToWorld.elements;
  const [zi, zj, zk, zt] = zRow(frame);
  const reach = halfDepth(frame);
  const onPlane = shape.kind !== "ball";
  // Cut by the plane itself: an oblique stack.
  const cut = onPlane && slice === null && frame.zAxis !== null;
  const r2 = shape.kind === "polygon" ? 0 : shape.radius * shape.radius;

  let hit: [number, number, number] | null = null;
  if (shape.kind !== "polygon") {
    hit = voxelAtWorld(frame, new THREE.Vector3(shape.b[0], shape.b[1], viewZ));
    if (hit && onPlane && slice !== null && frame.zAxis !== null) hit[2] = slice;
  }
  let hitVisited = false;

  const consider = (i: number, j: number, k: number) => {
    const ci = i + 0.5;
    const cj = j + 0.5;
    const ck = k + 0.5;
    const x = e[0] * ci + e[4] * cj + e[8] * ck + e[12];
    const y = e[1] * ci + e[5] * cj + e[9] * ck + e[13];
    if (cut) {
      // The plane passes through the voxel's box: its centre within half the box's depth.
      const d = zi * ci + zj * cj + zk * ck + zt - viewZ;
      if (!(d > -reach && d <= reach)) return;
    }
    let inside: boolean;
    if (shape.kind === "polygon") inside = insidePolygon(shape.points, x, y);
    else if (shape.kind === "capsule") inside = segmentDistanceSq(shape.a, shape.b, 0, x, y, 0) <= r2;
    else {
      const z = zi * ci + zj * cj + zk * ck + zt;
      inside = segmentDistanceSq(shape.a, shape.b, viewZ, x, y, z) <= r2;
    }
    if (!inside) return;
    if (hit && i === hit[0] && j === hit[1] && k === hit[2]) hitVisited = true;
    visit(i, j, k);
  };

  const row = [zi, zj, zk];
  const depth = depthSlotOf(frame);
  if (cut && Math.abs(row[depth]) > 1e-12) {
    // Across the view two slots at a time; along the third only the few voxels
    // the plane passes through, solved from `-reach < d <= reach`. A full box
    // of a tilted stack would be the brush's area times its whole depth.
    const [u, v] = [0, 1, 2].filter((slot) => slot !== depth);
    const rd = row[depth];
    const index = [0, 0, 0];
    for (let b = bounds.min[v]; b <= bounds.max[v]; b++) {
      for (let a = bounds.min[u]; a <= bounds.max[u]; a++) {
        const offset = row[u] * (a + 0.5) + row[v] * (b + 0.5) + zt - viewZ;
        // The voxel centre's depth `n + 0.5` the plane allows.
        const from = rd > 0 ? Math.floor((-reach - offset) / rd - 0.5) + 1 : Math.ceil((reach - offset) / rd - 0.5);
        const to = rd > 0 ? Math.floor((reach - offset) / rd - 0.5) : Math.ceil((-reach - offset) / rd - 0.5) - 1;
        for (let n = Math.max(from, bounds.min[depth]); n <= Math.min(to, bounds.max[depth]); n++) {
          index[u] = a;
          index[v] = b;
          index[depth] = n;
          consider(index[0], index[1], index[2]);
        }
      }
    }
  } else {
    for (let k = bounds.min[2]; k <= bounds.max[2]; k++) {
      for (let j = bounds.min[1]; j <= bounds.max[1]; j++) {
        for (let i = bounds.min[0]; i <= bounds.max[0]; i++) consider(i, j, k);
      }
    }
  }
  if (hit && !hitVisited) visit(hit[0], hit[1], hit[2]);
};

/** The plane of the mask that is slice `k` of the frame's stack. */
export const sliceOf = (frame: PlaneFrame, k: number): MaskPlane => {
  const fixed = [...frame.fixed];
  if (frame.zAxis !== null) fixed[frame.zAxis] = k;
  return { xAxis: frame.xAxis, yAxis: frame.yAxis, fixed };
};

/** The rect of a slice that `bounds` covers, both ends included. */
export const sliceRectOf = (bounds: LatticeBounds): PlaneRect => ({
  minX: bounds.min[0],
  minY: bounds.min[1],
  maxX: bounds.max[0],
  maxY: bounds.max[1],
});

/** The chunk keys `bounds` overlaps, every slice of it. */
export const chunksInBounds = (editor: MaskEditor, frame: PlaneFrame, bounds: LatticeBounds): string[] => {
  const { chunks } = editor.grid;
  const axes = [frame.xAxis, frame.yAxis, frame.zAxis];
  const coord = frame.fixed.map((value, axis) => Math.floor(value / chunks[axis]));
  const ranges = [0, 1, 2].map((slot) => {
    const axis = axes[slot];
    if (axis === null) return [0, 0] as const;
    return [Math.floor(bounds.min[slot] / chunks[axis]), Math.floor(bounds.max[slot] / chunks[axis])] as const;
  });
  const out: string[] = [];
  for (let cz = ranges[2][0]; cz <= ranges[2][1]; cz++) {
    for (let cy = ranges[1][0]; cy <= ranges[1][1]; cy++) {
      for (let cx = ranges[0][0]; cx <= ranges[0][1]; cx++) {
        coord[frame.xAxis] = cx;
        coord[frame.yAxis] = cy;
        if (frame.zAxis !== null) coord[frame.zAxis] = cz;
        out.push(chunkKey(coord));
      }
    }
  }
  return out;
};

/** A rectangle of the view's plane, in world units. */
export type WorldRect = { x: number; y: number; width: number; height: number };

/**
 * What the view shows of the mask over `rect`, `columns` × `rows` samples:
 * at every sample's centre, the id of the voxel the plane passes through
 * there (0 off the mask). The oblique draft and previews are drawn from this,
 * the way the flat view cuts the bricks of a tilted stack.
 */
export const sampleCut = (
  frame: PlaneFrame,
  viewZ: number,
  rect: WorldRect,
  columns: number,
  rows: number,
  read: (i: number, j: number, k: number) => number,
  out: Uint32Array = new Uint32Array(columns * rows),
): Uint32Array => {
  const w = frame.worldToLattice.elements;
  const shape = latticeShapeOf(frame);
  const stepX = rect.width / columns;
  const stepY = rect.height / rows;
  // Lattice = W · (x, y, viewZ, 1): linear in the sample, stepped per column and row.
  const at = (x: number, y: number, slot: number) => w[slot] * x + w[4 + slot] * y + w[8 + slot] * viewZ + w[12 + slot];
  const dx = [0, 1, 2].map((slot) => w[slot] * stepX);
  const dy = [0, 1, 2].map((slot) => w[4 + slot] * stepY);
  const x0 = rect.x + stepX / 2;
  const y0 = rect.y + stepY / 2;
  const start = [0, 1, 2].map((slot) => at(x0, y0, slot));
  const flat = frame.zAxis === null;
  for (let r = 0; r < rows; r++) {
    let li = start[0] + dy[0] * r;
    let lj = start[1] + dy[1] * r;
    let lk = start[2] + dy[2] * r;
    for (let c = 0; c < columns; c++) {
      const i = Math.floor(li);
      const j = Math.floor(lj);
      const k = flat ? 0 : Math.floor(lk);
      out[r * columns + c] =
        i >= 0 && j >= 0 && k >= 0 && i < shape[0] && j < shape[1] && k < shape[2] ? read(i, j, k) : 0;
      li += dx[0];
      lj += dx[1];
      lk += dx[2];
    }
  }
  return out;
};
