import { useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import { PopoverContent } from "@/core/ui/popover";
import { PLAN_POPOVER, RecordingPlan, type PlanView } from "@/mikro/components/recorded/RecordingPlan";
import { useDatasetRecording } from "@/mikro/lib/recording/useRecording";
import { useViewerStore } from "../../platform/stores/viewerStore";
import { useBrickStore } from "../bricks/store/brickSlice";
import { pointCoverage } from "./anchorVisibility";
import { onScreen, seenByAll, seenOf } from "./planViews";
import type { RecordedSection } from "./recordedSections";

/**
 * A dataset's recording as code, beside the sidebar and open while the scene is
 * used: it follows the probe, and says what is on screen while nothing is probed.
 */

const SectionPlan = ({
  section,
  dimSelections,
  onClose,
}: {
  section: RecordedSection;
  /** Where the sliders stand, a layer at a time. */
  dimSelections: (layerId: string) => Readonly<Record<string, number>>;
  onClose: () => void;
}) => {
  const { datasetId, layers, looks } = section;
  const recorded = useDatasetRecording(datasetId);
  const ranges = useViewerStore(useShallow((state) => layers.map(({ id }) => state.layerViewRanges[id])));
  const slices = useBrickStore(
    useShallow((state) =>
      layers.map(({ id }) => {
        const plan = state.nodePlans[id];
        return plan?.mode === "2D" ? plan.slabZ : null;
      }),
    ),
  );
  const views = useMemo((): PlanView[] => {
    const places = new Map(looks.flatMap(({ place }) => (place ? [[place.id, place] as const] : [])));
    // The live probe is the last of them, and what is wanted while there is one.
    const probed = [...places.values()].reverse().map((place) => ({
      ...place,
      view: seenByAll(
        looks.flatMap((look) =>
          look.place?.id === place.id && look.coords ? [seenOf(pointCoverage(look.layer, look.coords))] : [],
        ),
      ),
    }));
    const screen = seenByAll(
      layers.map((layer, index) => onScreen(layer, dimSelections(layer.id), ranges[index], slices[index])),
    );
    return [...probed, { id: "screen", name: "On screen", view: screen }];
  }, [layers, looks, dimSelections, ranges, slices]);
  if (!recorded) return null;
  return <RecordingPlan dataset={recorded} views={views} onClose={onClose} />;
};

export const ProbedPlan = (props: React.ComponentProps<typeof SectionPlan>) => (
  <PopoverContent
    side="left"
    align="start"
    sideOffset={12}
    className={PLAN_POPOVER}
    // The scene is used while this is open, and keeps the keyboard: P probes.
    onOpenAutoFocus={(event) => event.preventDefault()}
    onInteractOutside={(event) => event.preventDefault()}
  >
    <SectionPlan {...props} />
  </PopoverContent>
);
