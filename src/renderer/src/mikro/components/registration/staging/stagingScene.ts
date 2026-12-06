/**
 * The STAGING scene: two coordinate systems in one picture, saved nowhere.
 *
 * Each side arrives as the server's preview of a scene over it
 * (`previewScene`): its layers, each placed in its OWN system. The fixed side
 * is the picture's world, so its layers are taken as they are. The moving
 * side's layers are drawn as if its axes were the fixed side's, slot by slot
 * (`correspondAxes`) — that is the draft's starting point, not a claim about
 * the data — and the session's delta moves them from there
 * (`D · asAffine`, scene/COORDINATE_SYSTEMS.md §1 R1a). No path is walked
 * here: each placement is the server's, with its destination axes renamed.
 *
 * Every layer gets an unsaved-layer id (`UNSAVED_LAYER_PREFIX`), so a layer
 * card's write is held instead of sent to a row that does not exist. The two
 * previews count their ids from the same -1; the side is part of the id.
 */
import { UNSAVED_LAYER_PREFIX } from "../../scene/sceneHost";
import type { AxisCorrespondence } from "../math/draftEdge";

export type StagingSide = "fixed" | "moving";

export const stagingLayerId = (side: StagingSide, id: string): string => `${UNSAVED_LAYER_PREFIX}${side}:${id}`;

export const stagingSideOf = (layerId: string): StagingSide | null =>
  layerId.startsWith(`${UNSAVED_LAYER_PREFIX}fixed:`)
    ? "fixed"
    : layerId.startsWith(`${UNSAVED_LAYER_PREFIX}moving:`)
      ? "moving"
      : null;

type PlacementLike = {
  matrix: readonly (readonly number[])[];
  outputAxes: readonly string[];
  total?: boolean | null;
  fields?: readonly { outputAxis: string }[] | null;
};

/**
 * A placement into the moving system, restated along the fixed system's axes.
 * A row for an axis with no counterpart is dropped: the picture has nowhere to
 * draw it.
 */
export const adoptPlacement = <P extends PlacementLike>(
  placement: P,
  correspondence: AxisCorrespondence,
  fixedAxes: readonly string[],
): P => {
  const rename = new Map(correspondence.pairs.map((pair) => [pair.moving, pair.fixed]));
  const matrix: (readonly number[])[] = [];
  const outputAxes: string[] = [];
  placement.outputAxes.forEach((name, row) => {
    const fixed = rename.get(name);
    if (!fixed) return;
    outputAxes.push(fixed);
    matrix.push(placement.matrix[row]);
  });
  const fields = (placement.fields ?? []).flatMap((field) => {
    const fixed = rename.get(field.outputAxis);
    return fixed ? [{ ...field, outputAxis: fixed }] : [];
  });
  const covered = new Set([...outputAxes, ...fields.map((field) => field.outputAxis)]);
  return { ...placement, matrix, outputAxes, fields, total: fixedAxes.every((name) => covered.has(name)) };
};

type LayerLike = { id: string; asAffine?: PlacementLike | null };
type SceneLike<L extends LayerLike> = {
  id: string;
  name: string;
  worldCoordinateSystem?: { axes: readonly { name: string }[] } | null;
  layers: readonly L[];
};

export const stageScenes = <L extends LayerLike, S extends SceneLike<L>>(sides: {
  fixed: S;
  moving: S;
  correspondence: AxisCorrespondence;
  id: string;
  name: string;
}): S => {
  const fixedAxes = (sides.fixed.worldCoordinateSystem?.axes ?? []).map((axis) => axis.name);
  return {
    ...sides.fixed,
    id: sides.id,
    name: sides.name,
    layers: [
      ...sides.fixed.layers.map((layer) => ({ ...layer, id: stagingLayerId("fixed", layer.id) })),
      ...sides.moving.layers.map((layer) => ({
        ...layer,
        id: stagingLayerId("moving", layer.id),
        asAffine: layer.asAffine ? adoptPlacement(layer.asAffine, sides.correspondence, fixedAxes) : layer.asAffine,
      })),
    ],
  };
};
