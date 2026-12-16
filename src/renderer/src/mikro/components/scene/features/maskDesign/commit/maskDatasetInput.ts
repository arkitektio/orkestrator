import {
  AxisType,
  CreatableTransformKind,
  DerivationSourceKind,
  PartKind,
  ScaleMethod,
  SegmentationKind,
  ValueRelation,
  type CreateDerivedArrayDatasetInput,
  type DerivedFromInput,
} from "@/mikro/api/graphql";
import type { MaskGrid } from "../grid/maskGrid";

/**
 * The `createDerivedArrayDataset` input a committed mask registers with. Every
 * part was checked against mikro's own input models and label-pyramid guard
 * (2026-12-03, dry run in the container):
 *
 * - `key` is `mask`, new or edited: the server names the dataset
 *   "<primary source> › mask" and files it with that source.
 * - `judgedFrom` (a person painted it) names the image FIRST — the primary derivation — as a
 *   DATASET with an IDENTITY over the axes the two share (the mask is the
 *   image's grid minus its channel) and `valueRelation: CATEGORIZED`. That
 *   is what makes a scene draw it as labels, and what makes mikro insist every
 *   level is MODE or NEAREST (`assert_pyramid_is_label_compliant`). The same
 *   statement `~/Code/testing/upload_spatialdata.py` makes for its masks.
 * - Every level states `scaleMethod: MODE`, its `scale` and its
 *   `translation`: mikro checks them against the shapes.
 * - One anchor with no axis anchors records the whole dataset as an INSTANCE
 *   segmentation (`ArrayDatasetFilter.segmentation` finds it).
 * - An EDITED mask also names the mask it was made from, after the image and
 *   without a transform: lineage only, so its placement cannot disagree with
 *   the image's. With no image to name, the base mask is the primary edge
 *   itself — IDENTITY and CATEGORIZED, the new mask sits where it sat.
 */
const derivations = (
  axisNames: string[],
  imageDatasetId: string | null,
  baseDatasetId: string | null,
): DerivedFromInput[] => {
  const primary = (dataset: string): DerivedFromInput => ({
    kind: DerivationSourceKind.Dataset,
    dataset,
    valueRelation: ValueRelation.Categorized,
    transform: {
      kind: CreatableTransformKind.ByDimension,
      parts: [{ kind: PartKind.Identity, inputAxes: axisNames, outputAxes: axisNames }],
    },
  });
  if (imageDatasetId && baseDatasetId) {
    return [primary(imageDatasetId), { kind: DerivationSourceKind.Dataset, dataset: baseDatasetId }];
  }
  const only = imageDatasetId ?? baseDatasetId;
  if (!only) throw new Error("A mask must derive from the image it was drawn on or the mask it was edited from.");
  return [primary(only)];
};

export const maskDatasetInput = (opts: {
  grid: MaskGrid;
  /** The datalayer store of each level, level 0 first. */
  levelStores: readonly string[];
  /** The image the mask was drawn on, when known. */
  imageDatasetId: string | null;
  /** Editing: the mask this one was made from. */
  baseDatasetId?: string | null;
}): CreateDerivedArrayDatasetInput => {
  const { grid, levelStores } = opts;
  if (levelStores.length !== grid.levels.length) {
    throw new Error(`The mask has ${grid.levels.length} levels but ${levelStores.length} stores.`);
  }
  const axisNames = grid.axes.map((axis) => axis.name);
  return {
    key: "mask",
    data: levelStores[0],
    axes: grid.axes.map((axis) => ({ name: axis.name, type: axis.type as AxisType })),
    scales: grid.levels.slice(1).map((level) => ({
      level: level.level,
      array: levelStores[level.level],
      scaleMethod: ScaleMethod.Mode,
      scale: level.scale,
      translation: level.translation,
    })),
    anchors: [{ axisAnchors: [], segmentation: { kind: SegmentationKind.Instance } }],
    // Painted by a person: the same edges, stored as their judgement.
    judgedFrom: derivations(axisNames, opts.imageDatasetId, opts.baseDatasetId ?? null),
  };
};
