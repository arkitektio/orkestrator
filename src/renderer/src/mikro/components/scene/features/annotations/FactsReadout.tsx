import { useMemo } from "react";
import { FactBoxes } from "@/mikro/components/recorded/FactBoxes";
import { factPositions } from "@/mikro/components/recorded/factGroups";
import type { AxisCoords } from "@/mikro/lib/coords/axisPath";
import type { FactsLike } from "@/mikro/lib/facts/factsAt";
import type { LayerState } from "../../platform/stores/sceneStore";
import { layerCoverage, pointCoverage } from "./anchorVisibility";

/**
 * A dataset's facts at the probed places, or at what the layer shows while
 * nothing is probed: what recorded it, drawn as it was set there, when it was
 * acquired and how each part was set. Worked out from facts fetched
 * once; probing asks the server nothing.
 */

export type ProbedPlace<R> = { reading: R; coords: AxisCoords };

export const FactsReadout = <R,>({
  layer,
  dataset,
  places,
  dimSelections,
  caption,
}: {
  layer: LayerState;
  dataset: FactsLike;
  /** The probed places; empty: what the layer is showing. */
  places: readonly ProbedPlace<R>[];
  /** Where the layer's sliders stand, for what it is showing. */
  dimSelections?: Readonly<Record<string, number>>;
  /** Who a box is about: the probe points it holds at. */
  caption?: (readings: R[]) => React.ReactNode;
}) => {
  const positions = useMemo(
    () =>
      places.length === 0
        ? factPositions<R | null>(layerCoverage(layer, dimSelections ?? {}), null)
        : places.flatMap(({ reading, coords }) =>
            factPositions<R | null>(pointCoverage(layer, coords), reading),
          ),
    [layer, places, dimSelections],
  );
  return <FactBoxes dataset={dataset} positions={positions} caption={caption} />;
};
