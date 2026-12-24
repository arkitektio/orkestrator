import { useMemo } from "react";
import { RecordedBoxes } from "@/mikro/components/recorded/RecordedBoxes";
import { recordedPositions, type ChannelNames } from "@/mikro/components/recorded/recordedGroups";
import type { AxisCoords } from "@/mikro/lib/coords/axisPath";
import type { RecordedLike } from "@/mikro/lib/recording/recordingAt";
import type { LayerState } from "../../platform/stores/sceneStore";
import { layerCoverage, pointCoverage } from "./anchorVisibility";

/**
 * How a dataset was recorded at the probed places, or at what the layer shows
 * while nothing is probed: what recorded it, drawn as it was set there, when
 * that was and how each part was set. Worked out from a recording fetched once;
 * probing asks the server nothing.
 */

export type ProbedPlace<R> = { reading: R; coords: AxisCoords };

export const RecordedReadout = <R,>({
  layer,
  dataset,
  places,
  dimSelections,
  names,
  caption,
}: {
  layer: LayerState;
  dataset: RecordedLike;
  /** The probed places; empty: what the layer is showing. */
  places: readonly ProbedPlace<R>[];
  /** Where the layer's sliders stand, for what it is showing. */
  dimSelections?: Readonly<Record<string, number>>;
  /** What the layer's channels are called. */
  names?: ChannelNames;
  /** Who a box is about: the probe points it holds at. */
  caption?: (readings: R[]) => React.ReactNode;
}) => {
  const positions = useMemo(
    () =>
      places.length === 0
        ? recordedPositions<R | null>(layerCoverage(layer, dimSelections ?? {}), null, names)
        : places.flatMap(({ reading, coords }) =>
            recordedPositions<R | null>(pointCoverage(layer, coords), reading, names),
          ),
    [layer, places, dimSelections, names],
  );
  return <RecordedBoxes dataset={dataset} positions={positions} caption={caption} />;
};
