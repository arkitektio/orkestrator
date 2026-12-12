import * as THREE from "three";
import { repivotPreservingView } from "./orbitPivot";
import { nearestChordMidpointAlongRay } from "./panScale";
import { gatherLayerWorldBoxes } from "../visibility/layerBoxes";
import type { CropBox } from "../coords/cropBox";

/** The controls surface a recenter needs (structural, as everywhere). */
export type RecenterControls = {
  target: THREE.Vector3;
  update: () => void;
  dispatchEvent?: (event: { type: string }) => void;
};

export const asRecenterControls = (controls: unknown): RecenterControls | null =>
  controls && typeof controls === "object" && "target" in controls ? (controls as RecenterControls) : null;

/**
 * Recenter the view on `world` and make it the orbit pivot: the point snaps
 * to the screen center with the view direction and distance unchanged
 * (`repivotPreservingView` — the target always sits on the view axis, so the
 * preserved camera-relative offset lands the point exactly where the old
 * target was on screen: the center). The probe menu's "Center view here"
 * (`features/probe/menu/ProbeFloat`); this used to be the 3D double-click.
 *
 * Arms `InitialCameraFit`'s latch the way a real gesture would (the
 * claimCamera pattern: a "start" paired with an "end", so
 * `cameraInteraction`, latched via onStart/onEnd, does not stick true for the
 * session). False when the camera did not move.
 */
export const recenterAt = (
  { camera, controls, invalidate }: { camera: THREE.Camera; controls: RecenterControls; invalidate: () => void },
  world: readonly [number, number, number],
): boolean => {
  if (!repivotPreservingView({ camera, controls }, new THREE.Vector3(world[0], world[1], world[2]))) return false;
  controls.dispatchEvent?.({ type: "start" });
  controls.dispatchEvent?.({ type: "end" });
  invalidate(); // frameloop="demand"
  return true;
};

const scratchBoxes: THREE.Box3[] = []; // pooled, per gather (layerBoxes contract)

/**
 * Where a ray meets the CONTENT when no layer could say (nothing resident
 * yet, no volume answering): the midpoint of its chord through the nearest
 * layer box (`nearestChordMidpointAlongRay`: the box the user pointed at
 * beats any union math), clipped to the crop — content hidden outside it is
 * not a target. Null on the background.
 */
export const contentPointAlongRay = (
  ray: THREE.Ray,
  trackables: Parameters<typeof gatherLayerWorldBoxes>[0],
  cropBox: CropBox | null,
): [number, number, number] | null => {
  gatherLayerWorldBoxes(trackables, scratchBoxes, cropBox);
  const depth = nearestChordMidpointAlongRay(ray.origin, ray.direction, scratchBoxes, Number.NaN);
  if (!Number.isFinite(depth) || !(depth > 0)) return null;
  const point = ray.origin.clone().addScaledVector(ray.direction, depth);
  return [point.x, point.y, point.z];
};
