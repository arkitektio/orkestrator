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
import { CORRECTED, TRACED_ON } from "../../../platform/model/judgedRoles";
import type { MaskGrid } from "../grid/maskGrid";

/** What a mask names as the data it was painted on. */
export type MaskSource = { role?: string } & (
  | { kind: DerivationSourceKind.Lens; lens: string }
  | { kind: DerivationSourceKind.Dataset; dataset: string }
);

export const datasetSource = (dataset: string, role?: string): MaskSource => ({
  kind: DerivationSourceKind.Dataset,
  dataset,
  ...(role && { role }),
});

/**
 * The lens a mask is painted through: the selection its layer draws, whatever
 * that selects. A lens cutting an axis the mask keeps (a crop, one timepoint)
 * counts from its own start, so the IDENTITY would misplace the mask: that one
 * names the dataset.
 */
export const maskSourceOf = (
  lens: { id: string; slices: readonly { axis: string }[]; dataset: { id: string } },
  grid: MaskGrid,
): MaskSource =>
  lens.slices.some((slice) => grid.axes.some((axis) => axis.name === slice.axis))
    ? datasetSource(lens.dataset.id, TRACED_ON)
    : { kind: DerivationSourceKind.Lens, lens: lens.id, role: TRACED_ON };

/**
 * The `createDerivedArrayDataset` input a committed mask registers with. Every
 * part was checked against mikro's own input models and label-pyramid guard
 * (2026-12-03, dry run in the container):
 *
 * - `key` is `mask`, new or edited: the server names the dataset
 *   "<primary source> › mask" and files it with that source.
 * - `judgedFrom` (a person painted it) names the image FIRST — the primary derivation — as the
 *   LENS it was painted through, or its whole dataset (`maskSourceOf`), with
 *   an IDENTITY over the axes the two share and `valueRelation: CATEGORIZED`. That
 *   is what makes a scene draw it as labels, and what makes mikro insist every
 *   level is MODE or NEAREST (`assert_pyramid_is_label_compliant`). The same
 *   statement `~/Code/testing/upload_spatialdata.py` makes for its masks.
 * - Every level states `scaleMethod: MODE`, its `scale` and its
 *   `translation`: mikro checks them against the shapes.
 * - One anchor with no axis anchors records the whole dataset as an INSTANCE
 *   segmentation (`ArrayDatasetFilter.segmentation` finds it).
 * - Each source states its role: the image `traced_on`, an edited mask `corrected`.
 * - An EDITED mask also names the mask it was made from, after the image and
 *   without a transform: lineage only, so its placement cannot disagree with
 *   the image's. With no image to name, the base mask is the primary edge
 *   itself — IDENTITY and CATEGORIZED, the new mask sits where it sat.
 */
const derivations = (
  axisNames: string[],
  image: MaskSource | null,
  baseDatasetId: string | null,
): DerivedFromInput[] => {
  const primary = (source: MaskSource): DerivedFromInput => ({
    ...source,
    valueRelation: ValueRelation.Categorized,
    transform: {
      kind: CreatableTransformKind.ByDimension,
      parts: [{ kind: PartKind.Identity, inputAxes: axisNames, outputAxes: axisNames }],
    },
  });
  const base = baseDatasetId ? datasetSource(baseDatasetId, CORRECTED) : null;
  if (image && base) return [primary(image), base];
  const only = image ?? base;
  if (!only) throw new Error("A mask must derive from the image it was drawn on or the mask it was edited from.");
  return [primary(only)];
};

export const maskDatasetInput = (opts: {
  grid: MaskGrid;
  /** The datalayer store of each level, level 0 first. */
  levelStores: readonly string[];
  /** What the mask was drawn on, when known. */
  image: MaskSource | null;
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
    judgedFrom: derivations(axisNames, opts.image, opts.baseDatasetId ?? null),
  };
};
