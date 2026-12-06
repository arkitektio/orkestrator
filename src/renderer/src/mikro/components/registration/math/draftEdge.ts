/**
 * A draft between two coordinate systems → the edge that stores it.
 *
 * The staging session (`staging/`) draws the moving system B in the fixed
 * system A as if their axes were the same ones, slot by slot (x on x, y on y,
 * z on z; any other axis on its namesake), with the draft `D` on top. So the
 * edge B → A the draft stands for is
 *
 *   E = embed(D) · I
 *
 * with `I` that slot-by-slot identity — which is exactly what
 * `leftMultiplyWorldDelta` computes for an existing edge, given `I` as the
 * edge. An untouched draft therefore saves as the identity it was drawn as.
 *
 * Pure, and imports nothing generated (`registrationImports.test.ts`).
 */
import {
  leftMultiplyWorldDelta,
  reorderAxes,
  type NamedAffine,
  type SpatialTriple,
} from "../../../lib/coords/namedAffine";
import type { ByDimensionTransformVariables } from "../../../forms/registration/mapping";
import { det3, linear3, type Mat4 } from "./mat4";

export type AxisPair = { moving: string; fixed: string };

export type AxisCorrespondence = {
  /** [x, y, z] of each side, null where a side has no such axis. */
  fixedSpatial: [string | null, string | null, string | null];
  movingSpatial: [string | null, string | null, string | null];
  /** Every axis of the moving system that has a counterpart, spatial ones first. */
  pairs: AxisPair[];
  /** Axes of the moving system nothing in the fixed one answers to: not drawn, not stored. */
  unmatched: string[];
};

type AxisLike = { name: string; type?: string | null };

/**
 * Which axis of the moving system is drawn along which axis of the fixed one.
 * Spatial axes pair by slot, whatever they are called; every other axis pairs
 * with an axis of the same name and type, or with nothing.
 */
export const correspondAxes = (sides: {
  fixed: { axes: readonly AxisLike[]; spatial: SpatialTriple };
  moving: { axes: readonly AxisLike[]; spatial: SpatialTriple };
}): AxisCorrespondence => {
  const triple = (spatial: SpatialTriple) =>
    [spatial[0] ?? null, spatial[1] ?? null, spatial[2] ?? null] as [string | null, string | null, string | null];
  const fixedSpatial = triple(sides.fixed.spatial);
  const movingSpatial = triple(sides.moving.spatial);
  const pairs: AxisPair[] = [];
  const unmatched: string[] = [];
  for (let slot = 0; slot < 3; slot++) {
    const moving = movingSpatial[slot];
    const fixed = fixedSpatial[slot];
    if (moving && fixed) pairs.push({ moving, fixed });
    else if (moving) unmatched.push(moving);
  }
  const spatial = new Set(movingSpatial.filter(Boolean));
  const fixedSpatialNames = new Set(fixedSpatial.filter(Boolean));
  for (const axis of sides.moving.axes) {
    if (spatial.has(axis.name)) continue;
    const namesake = sides.fixed.axes.find(
      (candidate) =>
        candidate.name === axis.name && candidate.type === axis.type && !fixedSpatialNames.has(candidate.name),
    );
    if (namesake) pairs.push({ moving: axis.name, fixed: namesake.name });
    else unmatched.push(axis.name);
  }
  return { fixedSpatial, movingSpatial, pairs, unmatched };
};

/** The slot-by-slot identity the staging scene draws the moving system with. */
export const identityBetween = (pairs: readonly AxisPair[]): NamedAffine => ({
  inputAxes: pairs.map((pair) => pair.moving),
  outputAxes: pairs.map((pair) => pair.fixed),
  matrix: pairs.map((_, row) => [...pairs.map((__, column) => (row === column ? 1 : 0)), 0]),
});

export type DraftEdgePlan =
  | { ok: true; affine: NamedAffine; transform: ByDimensionTransformVariables }
  | { ok: false; reason: string };

export const planDraftEdge = (context: {
  delta: Mat4;
  correspondence: AxisCorrespondence;
  /**
   * [x, y, z] of the fixed system AS THE VIEW SHOWS IT (`useSceneWorld`): the
   * delta is taken on screen, and a view may show the world's axes permuted.
   */
  worldSpatial: SpatialTriple;
  /** Full axis-name order of the moving / fixed systems. */
  inputOrder?: readonly string[] | null;
  outputOrder?: readonly string[] | null;
}): DraftEdgePlan => {
  const { delta, correspondence } = context;
  if (delta.some((row) => row.some((value) => !Number.isFinite(value)))) {
    return { ok: false, reason: "The alignment contains a non-finite number." };
  }
  if (Math.abs(det3(linear3(delta))) < 1e-12) {
    return { ok: false, reason: "The alignment collapses an axis, so it could never be walked backwards." };
  }
  if (!correspondence.pairs.length) {
    return { ok: false, reason: "The two coordinate systems share no axis to align along." };
  }
  // The moving system's axis under each screen slot: the fixed axis shown
  // there, through the correspondence.
  const dataSpatial = context.worldSpatial.map((name) => {
    const slot = name ? correspondence.fixedSpatial.indexOf(name) : -1;
    return slot === -1 ? null : correspondence.movingSpatial[slot];
  });
  const result = leftMultiplyWorldDelta(identityBetween(correspondence.pairs), delta, {
    worldSpatial: context.worldSpatial,
    dataSpatial,
  });
  if (!result.ok) return result;
  const affine = reorderAxes(result.affine, { input: context.inputOrder, output: context.outputOrder });
  return {
    ok: true,
    affine,
    transform: {
      kind: "BY_DIMENSION",
      parts: [
        { kind: "AFFINE", inputAxes: [...affine.inputAxes], outputAxes: [...affine.outputAxes], affine: affine.matrix },
      ],
    },
  };
};
