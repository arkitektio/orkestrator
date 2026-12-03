import { atlasKindForGeometry, atlasSlotBytes } from "./atlasFormat";
import type { BrickSpec } from "./brickSpec";
import { brickGridForLevel, totalBrickCount } from "./nodeAddress";
import { MIN_POOL_HEADROOM_SLOTS } from "./poolBudget";
import type { LayerLevelGeometry } from "../../../platform/coords/levelGeometry";

/**
 * Which pools in view get made at all (OCTREE_RENDERER.md §2.5, "Pools follow
 * visibility").
 *
 * Every pool is allocated at least its floor: the whole coarsest level plus
 * the headroom slots (`createLayerBrickPool`'s `minSlots`), whatever its share
 * of the budget. A whole 96-well 3D plate in view therefore asks for 96
 * floors, which can be far past the device budget before a single brick is
 * finer than the coarsest. The tracker admits pools biggest on screen first
 * while their floors fit the budget; the rest are DEFERRED: their plans are
 * empty and say so (`LayerNodePlan.deferred`), residency makes them no pool,
 * and the scene draws their outline and asks to zoom in. Scenes whose floors
 * fit defer nothing: on the test server's corpus no 2D scene would, and 3 of
 * 27 multi-dataset 3D scenes (already past the budget before).
 */

/** Slots a fresh pool is never allocated below: the coarsest level plus the
 * headroom, or the whole pyramid when that is smaller. */
export function poolFloorSlots(geometry: LayerLevelGeometry, spec: BrickSpec): number {
  const coarsestGrid = brickGridForLevel(geometry, spec, geometry.levels.length - 1);
  return Math.min(
    totalBrickCount(geometry, spec),
    coarsestGrid[0] * coarsestGrid[1] * coarsestGrid[2] + MIN_POOL_HEADROOM_SLOTS,
  );
}

/** `poolFloorSlots` in bytes of this pool's atlas. */
export function poolFloorBytes(geometry: LayerLevelGeometry, spec: BrickSpec): number {
  return poolFloorSlots(geometry, spec) * atlasSlotBytes(spec, atlasKindForGeometry(geometry));
}

export type AdmissionCandidate = {
  poolKey: string;
  /** What it costs: its floor, or its live atlas when that is bigger. */
  floorBytes: number;
  /** Its largest member's size on screen, px, from metadata (Infinity: no
   * camera yet, or a box reaching behind it). */
  screenPx: number;
  /** Its centre's distance from the view's, NDC (the tie-break: a plate's
   * wells are all one size, and the ones in the middle load first). */
  centreDistance: number;
  /** Admitted by the last plan: it counts as this much bigger, so a pool
   * does not flip in and out as the ranking jitters. */
  admittedBefore: boolean;
};

/** How much bigger an already admitted pool counts. */
export const ADMITTED_STICKINESS = 1.5;

/**
 * The pools to make, biggest on screen first, while their floors fit
 * `budgetBytes`. One that does not fit is skipped, not the end: a smaller
 * floor after it may still fit. The first is always admitted (one whose floor
 * alone is past the budget never gets here: `assessPoolViability`).
 */
export function admitPools(
  candidates: readonly AdmissionCandidate[],
  budgetBytes: number,
): Set<string> {
  const weight = (c: AdmissionCandidate) =>
    c.admittedBefore ? c.screenPx * ADMITTED_STICKINESS : c.screenPx;
  const ranked = [...candidates].sort(
    (a, b) =>
      weight(b) - weight(a) ||
      a.centreDistance - b.centreDistance ||
      (a.poolKey < b.poolKey ? -1 : a.poolKey > b.poolKey ? 1 : 0),
  );
  const admitted = new Set<string>();
  let spent = 0;
  for (const candidate of ranked) {
    if (admitted.size > 0 && spent + candidate.floorBytes > budgetBytes) continue;
    admitted.add(candidate.poolKey);
    spent += candidate.floorBytes;
  }
  return admitted;
}
