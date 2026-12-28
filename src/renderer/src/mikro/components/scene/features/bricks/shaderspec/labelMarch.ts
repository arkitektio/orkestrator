import type { Vec3 } from "../../../platform/coords/levelGeometry";

/**
 * CPU mirrors of the label raymarcher's own arithmetic
 * (`features/labels/labelNodeMaterials.ts`, `createLabelVolumeNodeMaterial`).
 * What it shares with the intensity raymarcher is mirrored in `raymarchStep.ts`.
 */

/**
 * The shortest step the mask raymarcher may take at step `step` of `maxSteps`,
 * having come `travelled` along a ray of length `rayLen`: what is left, over the
 * steps left. A march of such steps always crosses the ray, and one that hopped
 * gets the distance back as finer steps.
 */
export const remainingStride = (
  rayLen: number,
  travelled: number,
  step: number,
  maxSteps: number,
): number => Math.max(rayLen - travelled, 0) / Math.max(maxSteps - step, 1);

/**
 * How squarely a surface faces the ray, 0..1. `gradient` is per BASE VOXEL (a
 * covector), `dir` in base voxels, `voxel` the world size of a base voxel: the
 * product of the two needs no metric, their lengths do. 1 where there is no
 * gradient to speak of.
 */
export const headlight = (gradient: Vec3, dir: Vec3, voxel: Vec3): number => {
  const dot = gradient[0] * dir[0] + gradient[1] * dir[1] + gradient[2] * dir[2];
  const norm =
    Math.hypot(gradient[0] / voxel[0], gradient[1] / voxel[1], gradient[2] / voxel[2]) *
    Math.hypot(dir[0] * voxel[0], dir[1] * voxel[1], dir[2] * voxel[2]);
  return norm > 1e-6 ? Math.min(Math.abs(dot) / norm, 1) : 1;
};
