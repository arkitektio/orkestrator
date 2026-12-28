import { formatUnit } from "@/core/util/units";
import { anchorSaying } from "@/mikro/lib/anchorSays";
import { contrastTitle } from "@/mikro/lib/contrast/contrastText";
import { isHounsfield } from "@/mikro/lib/contrast/hounsfield";
import { HOUNSFIELD_WINDOWS, type WindowPreset } from "@/mikro/lib/contrast/windows";
import type { LayerState } from "../model/layerModel";
import { pinsAt } from "../model/pinsAt";

/** What the values under a layer's levels are: "Attenuation" in "HU", with the windows usual for them. */
export type LayerReads = { label: string | null; unit: string | null; presets: readonly WindowPreset[] };

/** `channel`: the position on the layer's channel axis asked about; left out, the one its lens pins. */
export const layerReads = (layer: LayerState, channel?: number): LayerReads => {
  const anchors = layer.lens.activeAnchors;
  const picked = pinsAt(layer, layer.intensityAxis, channel);
  const meaning = anchorSaying(anchors, picked, (anchor) => anchor.meaning)?.meaning ?? null;
  const contrast = anchorSaying(anchors, picked, (anchor) => anchor.contrast)?.contrast ?? null;
  return {
    label: contrastTitle(contrast, meaning && { ...meaning, unit: null }),
    unit: formatUnit(meaning?.unit),
    presets: isHounsfield(meaning) ? HOUNSFIELD_WINDOWS : [],
  };
};

/** The channel's own histogram, else the first there is. */
export const layerHistogram = (layer: LayerState, channel?: number) => {
  const anchors = layer.lens.activeAnchors;
  const own = anchorSaying(anchors, pinsAt(layer, layer.intensityAxis, channel), (anchor) => anchor.valueHistogram);
  return (own ?? anchors.find((anchor) => anchor.valueHistogram))?.valueHistogram;
};
