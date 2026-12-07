/**
 * Slice interpolation footprint — the CPU mirror of `emitPlaneBilinear` in
 * `features/bricks/gpu/brickNodeMaterials.ts`; keep the two in lockstep.
 *
 * The 2D atlas is nearest-filtered with no brick border (`brickSpec.ts`), so
 * smoothing a slice cannot lean on hardware filtering: the shader takes the
 * four texel CENTRES around the sample on the resolved level's grid and blends
 * them itself. Everything here is per axis in the level's voxel space (x, y):
 *
 *  - texel centres sit at half-integers, so the lower corner is
 *    `floor(v − 0.5)` and the blend fraction is what is left over;
 *  - corners are clamped to the level's extent — the edge voxel is
 *    replicated, as the 3D border does at the volume boundary;
 *  - when every corner lies in the brick the sample resolved to (`fast`),
 *    the four taps read that one slot. Otherwise the footprint straddles a
 *    brick seam and each corner resolves its own brick (the shader's slow
 *    path, taken by roughly 2/payload of the pixels per axis).
 */

export type Vec2 = [number, number];

export type PlaneFootprint = {
  /** Lower / upper corner index per axis, clamped to [0, shape − 1]. */
  c0: Vec2;
  c1: Vec2;
  /** Blend fraction per axis (weight of the upper corner). */
  f: Vec2;
  /** Brick (on this level) the sample's own resolve lands in. */
  brick: Vec2;
  /** All four corners lie in `brick`: one slot serves the whole footprint. */
  fast: boolean;
};

/**
 * Footprint of a sample at continuous level-voxel position `v` (= base voxel
 * / level scale) on a level of `shape` voxels cut into `payload`-sized bricks.
 */
export function planeFootprint(v: Vec2, shape: Vec2, payload: Vec2): PlaneFootprint {
  const c0: Vec2 = [0, 0];
  const c1: Vec2 = [0, 0];
  const f: Vec2 = [0, 0];
  const brick: Vec2 = [0, 0];
  let fast = true;
  for (const a of [0, 1] as const) {
    const p = v[a] - 0.5;
    const i0 = Math.floor(p);
    f[a] = p - i0;
    c0[a] = Math.min(Math.max(i0, 0), shape[a] - 1);
    c1[a] = Math.min(Math.max(i0 + 1, 0), shape[a] - 1);
    // The resolve's own clamp (emitResolveBrickResidency): [0, shape − 0.5001].
    const centre = Math.min(Math.max(v[a], 0), shape[a] - 0.5001);
    brick[a] = Math.floor(centre / payload[a]);
    const lo = brick[a] * payload[a];
    const hi = lo + payload[a] - 1;
    if (c0[a] < lo || c1[a] > hi) fast = false;
  }
  return { c0, c1, f, brick, fast };
}

/** The four corner weights in the shader's corner order (00, 10, 01, 11). */
export function bilinearWeights(f: Vec2): [number, number, number, number] {
  const [fx, fy] = f;
  return [(1 - fx) * (1 - fy), fx * (1 - fy), (1 - fx) * fy, fx * fy];
}

/** Reference reconstruction of a 2D signal sampled at integer voxel indices. */
export function reconstructBilinear(
  sample: (x: number, y: number) => number,
  v: Vec2,
  shape: Vec2,
  payload: Vec2 = [256, 256],
): number {
  const { c0, c1, f } = planeFootprint(v, shape, payload);
  const [w00, w10, w01, w11] = bilinearWeights(f);
  return (
    w00 * sample(c0[0], c0[1]) +
    w10 * sample(c1[0], c0[1]) +
    w01 * sample(c0[0], c1[1]) +
    w11 * sample(c1[0], c1[1])
  );
}
