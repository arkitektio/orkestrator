import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";
import { ErrorNote } from "@/core/ui/error-note";
import { Popover, PopoverAnchor } from "@/core/ui/popover";
import { cn } from "@/core/util/utils";
import { PlanButton } from "@/mikro/components/recorded/RecordingPlan";
import { useDatasetRecordingState } from "@/mikro/lib/recording/useRecording";
import { layerDisplayLabel } from "../../platform/layerui/layerIdentity";
import { selectionsFor } from "../../platform/model/worldSelections";
import { useSceneStore, type LayerState } from "../../platform/stores/sceneStore";
import { useSelectionStore } from "../../platform/stores/selectionStore";
import { useViewerStore } from "../../platform/stores/viewerStore";
import { ProbedPlan } from "./ProbedPlan";
import { RecordedReadout } from "./RecordedReadout";
import {
  createRecordedLayersSelector,
  recordedSections,
  type Look,
  type ProbedPlace,
  type RecordedSection,
} from "./recordedSections";

/**
 * How what is looked at was recorded, the last section of the sidebar's
 * "Inspect" tab.
 *
 * With nothing probed it describes every visible layer at what it is showing;
 * with a probe or pinned points, those places, on every layer that reaches
 * them. A dataset's recording is said once and over its axes, so the layers of
 * one dataset share a fold (`recordedSections.ts`): `RecordedReadout` works out
 * what the recording comes to there, and `ProbedPlan` shows all of it as code
 * beside the sidebar. A dataset nobody recorded renders nothing.
 */

/** The channels a layer draws; one entry for a layer that has no channel axis. */
const drawnBy = ({ intensityAxis, channels, phasors }: LayerState): (number | null)[] =>
  intensityAxis ? [...channels, ...phasors].flatMap((node) => (node.visible ? [node.intensityIndex] : [])) : [null];

/**
 * What a box is about, only where that is not everything: the places when it
 * does not hold at all of them, the layers when others draw the same channel
 * (which channel it is, the picker above says already).
 */
const Caption = ({ looks, of }: { looks: readonly Look[]; of: RecordedSection }) => {
  const places = new Map<string, ProbedPlace>();
  for (const { place } of looks) if (place) places.set(place.id, place);
  const everywhere = new Set(of.looks.flatMap(({ place }) => place?.id ?? []));
  const shown = places.size < everywhere.size ? [...places.values()] : [];
  const layers = of.layers.filter((layer) => looks.some((look) => look.layer.id === layer.id));
  const drawn = new Set(layers.flatMap(drawnBy));
  const rivals = of.layers.filter((layer) => drawnBy(layer).some((channel) => drawn.has(channel)));
  const named = layers.length < rivals.length ? layers.map(layerDisplayLabel).join(", ") : null;
  if (shown.length === 0 && !named) return null;
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
      {shown.map((place) => (
        <span key={place.id} className="inline-flex items-center gap-1">
          <span className="size-1.5 rounded-full" style={{ backgroundColor: place.color }} />
          {place.name}
        </span>
      ))}
      {named}
    </span>
  );
};

/** One dataset's fold: only an open one works out what its recording comes to. */
const DatasetRecorded = ({
  section,
  alone,
  open,
  planned,
  onToggle,
  onPlan,
  onRecorded,
}: {
  section: RecordedSection;
  /** The only dataset there is to tell of: it needs no name. */
  alone: boolean;
  open: boolean;
  /** Its recording is open as code. */
  planned: boolean;
  onToggle: (datasetId: string, open: boolean) => void;
  onPlan: (datasetId: string) => void;
  /** Called once it is known that somebody recorded it. */
  onRecorded: (datasetId: string) => void;
}) => {
  const { datasetId, layers, looks } = section;
  const { recorded, error } = useDatasetRecordingState(datasetId);
  const isRecorded = recorded !== null;
  useEffect(() => {
    if (isRecorded) onRecorded(datasetId);
  }, [isRecorded, datasetId, onRecorded]);

  if (error) return <ErrorNote error={error} title="Couldn't load how this was acquired" />;
  if (!recorded) return null;
  const drawnAs = [...new Set(layers.map(layerDisplayLabel))].join(", ");
  const name = alone ? null : layers[0].lens.dataset.name || drawnAs;
  return (
    <div className="flex min-w-0 flex-col gap-3 text-[10px] text-foreground/85">
      <div className="flex min-h-6 min-w-0 items-center justify-between gap-2">
        <button
          type="button"
          aria-expanded={open}
          title={drawnAs}
          className="flex min-w-0 items-center gap-1 text-xs text-foreground"
          onClick={() => onToggle(datasetId, !open)}
        >
          <ChevronRight className={cn("size-3 shrink-0 text-muted-foreground transition-transform", open && "rotate-90")} />
          <span className="shrink-0 font-semibold">Acquisition</span>
          {name && <span className="truncate text-muted-foreground">{name}</span>}
        </button>
        {Boolean(recorded.recording?.blocks.length) && (
          <PlanButton aria-expanded={planned} onClick={() => onPlan(datasetId)} />
        )}
      </div>
      {open && (
        <RecordedReadout
          dataset={recorded}
          looks={looks}
          caption={(held) => <Caption looks={held} of={section} />}
        />
      )}
    </div>
  );
};

export const ProbeMetadata = () => {
  const points = useViewerStore((state) => state.probePoints);
  // The SETTLED live probe, never the hot field (P17).
  const live = useViewerStore((state) => state.probeReadout);
  const liveInfo = useViewerStore((state) => state.probeInfo);
  const dimSelections = useViewerStore((state) => state.dimSelections);
  const worldSelections = useViewerStore((state) => state.worldSelections);
  const layerAxisInstants = useViewerStore((state) => state.layerAxisInstants);
  const dataLayerId = useViewerStore((state) => state.dataLayerId);
  const selectedLayerId = useSelectionStore((state) => state.selectedLayerId);
  const [selectLayers] = useState(createRecordedLayersSelector);
  const layers = useSceneStore(selectLayers);

  const sliders = useMemo(
    () => ({ dimSelections, worldSelections, layerAxisInstants }),
    [dimSelections, worldSelections, layerAxisInstants],
  );
  const slidersOf = useCallback((layerId: string) => selectionsFor(sliders, layerId), [sliders]);
  const sections = useMemo(
    () => recordedSections({ layers, probed: { points, live, liveInfo }, sliders, selectedLayerId, dataLayerId }),
    [layers, points, live, liveInfo, sliders, selectedLayerId, dataLayerId],
  );

  // Kept here: the folds below come and go with the probe.
  const [toggled, setToggled] = useState<Readonly<Record<string, boolean>>>({});
  const [recordedIds, setRecordedIds] = useState<ReadonlySet<string>>(new Set());
  const [planned, setPlanned] = useState<string | null>(null);
  const toggle = useCallback(
    (datasetId: string, open: boolean) => setToggled((held) => ({ ...held, [datasetId]: open })),
    [],
  );
  const markRecorded = useCallback(
    (datasetId: string) => setRecordedIds((held) => (held.has(datasetId) ? held : new Set([...held, datasetId]))),
    [],
  );
  const plan = useCallback(
    (datasetId: string) => setPlanned((held) => (held === datasetId ? null : datasetId)),
    [],
  );
  const close = () => setPlanned(null);

  // The first that says anything is open, until the user says otherwise.
  const first = sections.find(({ datasetId }) => recordedIds.has(datasetId))?.datasetId;

  // The code stays while the probe is somewhere this dataset is not.
  const plannedSection = useMemo((): RecordedSection | null => {
    if (planned === null) return null;
    const shown = sections.find(({ datasetId }) => datasetId === planned);
    if (shown) return shown;
    const held = layers.filter((layer) => layer.lens.dataset.id === planned);
    return held.length > 0 ? { datasetId: planned, layers: held, looks: [] } : null;
  }, [planned, sections, layers]);

  return (
    <Popover open={plannedSection !== null} onOpenChange={(open) => !open && close()}>
      <PopoverAnchor asChild>
        <div className="flex min-w-0 flex-col gap-4">
          {sections.map((section) => (
            <DatasetRecorded
              key={section.datasetId}
              section={section}
              alone={sections.filter(({ datasetId }) => recordedIds.has(datasetId)).length < 2}
              open={toggled[section.datasetId] ?? section.datasetId === first}
              planned={section.datasetId === planned}
              onToggle={toggle}
              onPlan={plan}
              onRecorded={markRecorded}
            />
          ))}
        </div>
      </PopoverAnchor>
      {plannedSection && <ProbedPlan section={plannedSection} dimSelections={slidersOf} onClose={close} />}
    </Popover>
  );
};
