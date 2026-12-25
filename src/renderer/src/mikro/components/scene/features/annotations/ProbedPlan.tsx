import { useMemo } from "react";
import { PopoverContent } from "@/core/ui/popover";
import { PLAN_POPOVER, RecordingPlan, type PlanView } from "@/mikro/components/recorded/RecordingPlan";
import type { AxisCoords } from "@/mikro/lib/coords/axisPath";
import { useDatasetRecording } from "@/mikro/lib/recording/useRecording";
import type { LayerState } from "../../platform/stores/sceneStore";
import { useSceneStore } from "../../platform/stores/sceneStore";
import { useViewerStore } from "../../platform/stores/viewerStore";
import { useBrickStore } from "../bricks/store/brickSlice";
import { pointCoverage } from "./anchorVisibility";
import { useLayerDimSelections } from "./layerDimSelections";
import { onScreen, seenOf } from "./planViews";

/**
 * A layer's recording as code, beside the sidebar and open while the scene is
 * used: it follows the probe, and says what is on screen while nothing is probed.
 */

export type PlannedReading = { id: string; name: string; color: string; coords: AxisCoords };

const LayerPlan = ({
  layer,
  readings,
  onClose,
}: {
  layer: LayerState;
  readings: readonly PlannedReading[];
  onClose: () => void;
}) => {
  const recorded = useDatasetRecording(layer.lens.dataset.id);
  const dimSelections = useLayerDimSelections(layer.id);
  const range = useViewerStore((state) => state.layerViewRanges[layer.id]);
  const slice = useBrickStore((state) => {
    const plan = state.nodePlans[layer.id];
    return plan?.mode === "2D" ? plan.slabZ : null;
  });
  const views = useMemo((): PlanView[] => {
    // The live probe is the last of them, and what is wanted while there is one.
    const probed = [...readings].reverse().map(({ id, name, color, coords }) => ({
      id,
      name,
      color,
      view: seenOf(pointCoverage(layer, coords)),
    }));
    return [...probed, { id: "screen", name: "On screen", view: onScreen(layer, dimSelections, range, slice) }];
  }, [layer, readings, dimSelections, range, slice]);
  if (!recorded) return null;
  return <RecordingPlan dataset={recorded} views={views} onClose={onClose} />;
};

export const ProbedPlan = ({
  layerId,
  readings,
  onClose,
}: {
  layerId: string;
  readings: readonly PlannedReading[];
  onClose: () => void;
}) => {
  const layer = useSceneStore((state) => state.layers.find((candidate) => candidate.id === layerId) ?? null);
  return (
    <PopoverContent
      side="left"
      align="start"
      sideOffset={12}
      className={PLAN_POPOVER}
      // The scene is used while this is open, and keeps the keyboard: P probes.
      onOpenAutoFocus={(event) => event.preventDefault()}
      onInteractOutside={(event) => event.preventDefault()}
    >
      {layer && <LayerPlan layer={layer} readings={readings} onClose={onClose} />}
    </PopoverContent>
  );
};
