import { useMemo } from "react";
import { RecordedBoxes } from "@/mikro/components/recorded/RecordedBoxes";
import { channelNames, recordedPositions } from "@/mikro/components/recorded/recordedGroups";
import type { RecordedLike } from "@/mikro/lib/recording/recordingAt";
import type { LayerState } from "../../platform/stores/sceneStore";
import { layerCoverage, pointCoverage } from "./anchorVisibility";
import type { Look } from "./recordedSections";

/**
 * How a dataset was recorded at the probed places, or at what its layers show
 * while nothing is probed: what recorded it, drawn as it was set there, when
 * that was and how each part was set. Worked out from a recording fetched once;
 * probing asks the server nothing.
 */

/** What a layer's channels are called: the scene carries it. */
const channelsOf = (layer: LayerState) => {
  const named = channelNames(layer.lens.activeAnchors ?? []);
  return named?.axis === layer.intensityAxis ? named?.names : undefined;
};

export const RecordedReadout = ({
  dataset,
  looks,
  caption,
}: {
  dataset: RecordedLike;
  looks: readonly Look[];
  /** Who a box is about: the looks it holds for. */
  caption?: (looks: Look[]) => React.ReactNode;
}) => {
  const positions = useMemo(
    () =>
      looks.flatMap((look) => {
        const { layer, coords, dimSelections } = look;
        const covered = coords ? pointCoverage(layer, coords) : layerCoverage(layer, dimSelections);
        return recordedPositions<Look | null>(covered, look, channelsOf(layer));
      }),
    [looks],
  );
  return <RecordedBoxes dataset={dataset} positions={positions} caption={caption} />;
};
