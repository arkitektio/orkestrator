import type { InView, Seen } from "@/mikro/lib/recording/inView";
import type { LayerViewRange } from "../../platform/visibility/visibility";
import { layerCoverage, type AnchorLayer, type LayerCoverage } from "./anchorVisibility";

/** What a recording is read as code against: the places a layer covers, by axis. */

export const seenOf = ({ fixed, intensityAxis, intensityIndices }: LayerCoverage): InView => ({
  ...(intensityAxis ? { [intensityAxis]: { only: [...intensityIndices].sort((a, b) => a - b) } } : {}),
  ...Object.fromEntries(Object.entries(fixed).map(([axis, index]): [string, Seen] => [axis, { only: [index] }])),
});

/** What a layer has on screen: the part of x and y the camera shows, and in 2D the one slice that is drawn. */
export const onScreen = (
  layer: AnchorLayer,
  dimSelections: Readonly<Record<string, number>>,
  range?: Pick<LayerViewRange, "xRange" | "yRange" | "zRange">,
  slice?: number | null,
): InView => {
  const { x, y, z } = layer.renderAxes ?? {};
  const stretches: [string | null | undefined, readonly [number, number] | null | undefined][] = [
    [x, range?.xRange],
    [y, range?.yRange],
    [z, slice == null ? range?.zRange : [slice, slice + 1]],
  ];
  return {
    ...seenOf(layerCoverage(layer, dimSelections)),
    ...Object.fromEntries(
      stretches.flatMap(([axis, along]): [string, Seen][] =>
        // Up to, but not with, where it ends.
        axis && along && along[1] > along[0] ? [[axis, { from: along[0], to: along[1] - 1 }]] : [],
      ),
    ),
  };
};
