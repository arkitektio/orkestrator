import { useMemo } from "react";
import { selectionsFor } from "../../platform/model/worldSelections";
import { useViewerStore } from "../../platform/stores/viewerStore";

/** Where the sliders stand for one layer: its own frame on a world-timed dim, not a scene-wide index. */
export const useLayerDimSelections = (layerId: string): Readonly<Record<string, number>> => {
  const dimSelections = useViewerStore((state) => state.dimSelections);
  const worldSelections = useViewerStore((state) => state.worldSelections);
  const layerAxisInstants = useViewerStore((state) => state.layerAxisInstants);
  return useMemo(
    () => selectionsFor({ dimSelections, worldSelections, layerAxisInstants }, layerId),
    [dimSelections, worldSelections, layerAxisInstants, layerId],
  );
};
