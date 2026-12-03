import {
  AxisType,
  CreatableTransformKind,
  DerivationSourceKind,
  PartKind,
  ScaleMethod,
  SegmentationKind,
  ValueRelation,
  type CreateArrayDatasetInput,
} from "@/mikro/api/graphql";
import type { MaskGrid } from "../grid/maskGrid";

/**
 * The `createArrayDataset` input a committed mask registers with. Every part
 * was checked against mikro's own input models and label-pyramid guard
 * (2026-12-03, dry run in the container):
 *
 * - `derivedFrom` names the image FIRST — the primary derivation — as a
 *   DATASET with an IDENTITY over the axes the two share (the mask is the
 *   image's grid minus its channel) and `valueRelation: CATEGORIZED`. That
 *   is what makes a scene draw it as labels, and what makes mikro insist every
 *   level is MODE or NEAREST (`assert_pyramid_is_label_compliant`). The same
 *   statement `~/Code/testing/upload_spatialdata.py` makes for its masks.
 * - Every level states `scaleMethod: MODE`, its `scale` and its
 *   `translation`: mikro checks them against the shapes.
 * - One anchor with no axis anchors records the whole dataset as an INSTANCE
 *   segmentation (`ArrayDatasetFilter.segmentation` finds it).
 */
export const maskDatasetInput = (opts: {
  grid: MaskGrid;
  /** The datalayer store of each level, level 0 first. */
  levelStores: readonly string[];
  name: string;
  /** The image the mask was drawn on. */
  imageDatasetId: string;
  folder?: string | null;
}): CreateArrayDatasetInput => {
  const { grid, levelStores } = opts;
  if (levelStores.length !== grid.levels.length) {
    throw new Error(`The mask has ${grid.levels.length} levels but ${levelStores.length} stores.`);
  }
  const axisNames = grid.axes.map((axis) => axis.name);
  return {
    name: opts.name,
    data: levelStores[0],
    folder: opts.folder ?? undefined,
    axes: grid.axes.map((axis) => ({ name: axis.name, type: axis.type as AxisType })),
    scales: grid.levels.slice(1).map((level) => ({
      level: level.level,
      array: levelStores[level.level],
      scaleMethod: ScaleMethod.Mode,
      scale: level.scale,
      translation: level.translation,
    })),
    anchors: [{ axisAnchors: [], segmentation: { kind: SegmentationKind.Instance } }],
    derivedFrom: [
      {
        kind: DerivationSourceKind.Dataset,
        dataset: opts.imageDatasetId,
        valueRelation: ValueRelation.Categorized,
        transform: {
          kind: CreatableTransformKind.ByDimension,
          parts: [{ kind: PartKind.Identity, inputAxes: axisNames, outputAxes: axisNames }],
        },
      },
    ],
  };
};
