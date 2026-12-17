import { isLabelLayerState, type LayerState } from "../../../platform/model/layerModel";
import { TRACED_ON } from "../../../platform/model/judgedRoles";
import { datasetSource, maskSourceOf, type MaskSource } from "../commit/maskDatasetInput";
import type { MaskGrid } from "../grid/maskGrid";
import { maskGridForLayer } from "./planeMapping";

const sameGrid = (a: MaskGrid, b: MaskGrid) =>
  a.axes.length === b.axes.length &&
  a.axes.every((axis, index) => axis.name === b.axes[index].name) &&
  a.levels[0].shape.every((extent, index) => extent === b.levels[0].shape[index]);

/** The image layers under a mask's layer: on its grid, placed the same. */
export const imagesUnder = (mask: LayerState, grid: MaskGrid, layers: readonly LayerState[]): LayerState[] => {
  const placement = JSON.stringify(mask.affineMatrix ?? null);
  return layers.filter((candidate) => {
    if (candidate.id === mask.id || isLabelLayerState(candidate)) return false;
    const found = maskGridForLayer(candidate);
    return (
      !("refusal" in found) &&
      sameGrid(found.grid, grid) &&
      JSON.stringify(candidate.affineMatrix ?? null) === placement
    );
  });
};

type ImageLayer = Pick<LayerState, "id" | "visible"> & { lens: Parameters<typeof maskSourceOf>[0] };

/**
 * The image a corrected mask is judged on, from the images under it as they
 * are shown now: the only one shown, or the picked data layer, by its lens.
 * Several lenses of one dataset with none picked: that dataset. Nothing shown,
 * or no telling which image: the first still places the mask, with no role.
 */
export const correctedOn = (
  images: readonly ImageLayer[],
  grid: MaskGrid,
  dataLayerId: string | null,
): MaskSource | null => {
  const shown = images.filter((layer) => layer.visible !== false);
  const seen = shown.length === 1 ? shown[0] : shown.find((layer) => layer.id === dataLayerId);
  if (seen) return maskSourceOf(seen.lens, grid);
  const image = shown[0] ?? images[0];
  if (!image) return null;
  const dataset = image.lens.dataset.id;
  const known = shown.length > 0 && shown.every((layer) => layer.lens.dataset.id === dataset);
  return datasetSource(dataset, known ? TRACED_ON : undefined);
};
