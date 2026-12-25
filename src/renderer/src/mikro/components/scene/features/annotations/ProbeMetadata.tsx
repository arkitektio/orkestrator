import { createContext, memo, useContext, useMemo, useState } from "react";
import { Popover, PopoverAnchor } from "@/core/ui/popover";
import { PlanButton } from "@/mikro/components/recorded/RecordingPlan";
import { selectionsFor } from "../../platform/model/worldSelections";
import type { AxisCoords } from "@/mikro/lib/coords/axisPath";
import { channelNames } from "@/mikro/components/recorded/recordedGroups";
import { useDatasetRecording } from "@/mikro/lib/recording/useRecording";
import { layerDisplayLabel } from "../../platform/layerui/layerIdentity";
import { probeAxisCoords } from "../../platform/probe/probeCoords";
import {
  LIVE_PROBE_COLOR,
  isSameProbePoint,
  probePointColor,
} from "../../platform/probe/probePoints";
import { LayerState, useSceneStore } from "../../platform/stores/sceneStore";
import { useSelectionStore } from "../../platform/stores/selectionStore";
import { useViewerStore } from "../../platform/stores/viewerStore";
import { activeMetadataLayerId } from "./activeMetadataLayer";
import {
  ActiveAnchor,
  AnchorMetadata,
  useLayerAnchors,
  useLayerDimSelections,
  type PanelAnchor,
} from "./AnchorMetadata";
import { saysMoreThanHow, withoutHow } from "./AnchorSpokes";
import { matchAnchor, pointCoverage } from "./anchorVisibility";
import { ProbedPlan } from "./ProbedPlan";
import { RecordedReadout } from "./RecordedReadout";

/**
 * The acquisition metadata of what is being PROBED — the last section of the
 * sidebar's "Probe" tab.
 *
 * A dataset's `CoordinateAnchor`s pin metadata to coordinates, and a probe is
 * a coordinate: so for the live probe and every pinned probe point this shows
 * the anchors that apply AT that point — its voxel, and the collapsed dims it
 * was read at (`pointCoverage`). An anchor several points share is one box
 * captioned with their dots, not a box per point; points on different
 * timepoints or channels then differ visibly in which boxes carry their dot.
 *
 * With nothing probed it describes the ACTIVE layer and what that layer is
 * showing (`AnchorMetadata`), as the viewport's metadata overlay used to:
 * the layer selected in the Layers tab, otherwise the probe's own target.
 *
 * A dataset may instead have a RECORDING, said once and over its axes;
 * `RecordedReadout` works out what it comes to at the same places, and
 * `ProbedPlan` shows all of it as code beside the sidebar.
 *
 * `GetLensAnchors` (the heavy microscope state) mounts per probed layer and
 * only while this tab is open; the scene's thin projection draws meanwhile.
 * A layer with neither anchors nor a recording renders nothing.
 */

type Reading = { id: string; name: string; color: string; layerId: string; coords: AxisCoords };

const sameLens = (prev: { layer: LayerState }, next: { layer: LayerState }) =>
  prev.layer.lens === next.layer.lens && prev.layer.phasorAxis === next.layer.phasorAxis;

/** What anchors have to add: how the data was made is the recording's to say, where there is one. */
const besides = (anchors: readonly PanelAnchor[], recorded: boolean): readonly PanelAnchor[] =>
  recorded ? anchors.filter(saysMoreThanHow).map(withoutHow) : anchors;

/** What the anchors call the channels a layer shows. */
const channelsOf = (layer: LayerState, anchors: readonly PanelAnchor[]) => {
  const named = channelNames(anchors);
  return named?.axis === layer.intensityAxis ? named?.names : undefined;
};

/** Which layer's recording is open as code. Kept here: the sections below come and go with the probe. */
const OpenPlan = createContext<{ layerId: string | null; toggle: (layerId: string) => void }>({
  layerId: null,
  toggle: () => {},
});

const SectionTitle = ({ layer, recorded }: { layer: LayerState; recorded: boolean }) => {
  const { layerId, toggle } = useContext(OpenPlan);
  return (
    <div className="flex min-w-0 items-center gap-1">
      <span className="min-w-0 truncate text-[10px] font-medium text-foreground/60">
        Metadata · {layerDisplayLabel(layer)}
      </span>
      {recorded && <PlanButton aria-expanded={layerId === layer.id} onClick={() => toggle(layer.id)} />}
    </div>
  );
};

const captionOf = (readings: readonly Reading[]) => <ReadingDots readings={readings} />;

const ReadingDots = ({ readings }: { readings: readonly Reading[] }) => (
  <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-medium text-foreground/70">
    {readings.map((reading) => (
      <span key={reading.id} className="inline-flex items-center gap-1">
        <span className="size-1.5 rounded-full" style={{ backgroundColor: reading.color }} />
        {reading.name}
      </span>
    ))}
  </span>
);

/** The anchors of one layer, each captioned with the readings it applies to. */
const LayerProbeMetadata = ({
  layer,
  readings,
}: {
  layer: LayerState;
  readings: readonly Reading[];
}) => {
  const { anchors: all, loading } = useLayerAnchors(layer);
  const recorded = useDatasetRecording(layer.lens.dataset.id);
  const names = useMemo(() => channelsOf(layer, all), [layer, all]);
  const anchors = useMemo(() => besides(all, Boolean(recorded)), [all, recorded]);
  const places = useMemo(
    () => readings.map((reading) => ({ reading, coords: reading.coords })),
    [readings],
  );
  const [showOthers, setShowOthers] = useState(false);

  const { applying, others } = useMemo(() => {
    const coverages = readings.map((reading) => pointCoverage(layer, reading.coords));
    const applying: { anchor: PanelAnchor; readings: Reading[] }[] = [];
    const others: PanelAnchor[] = [];
    for (const anchor of anchors) {
      const matched = readings.filter(
        (_, index) => matchAnchor(anchor.coordinates, coverages[index]).satisfied,
      );
      if (matched.length > 0) applying.push({ anchor, readings: matched });
      else others.push(anchor);
    }
    return { applying, others };
  }, [anchors, layer, readings]);

  if (anchors.length === 0 && !recorded) return null;

  return (
    <div className="flex min-w-0 flex-col gap-1.5 text-[10px] text-foreground/85">
      <SectionTitle layer={layer} recorded={Boolean(recorded?.recording?.blocks.length)} />
      {recorded && (
        <RecordedReadout
          layer={layer}
          dataset={recorded}
          places={places}
          names={names}
          caption={captionOf}
        />
      )}
      {applying.length === 0 && !recorded && (
        <span className="text-foreground/40">Nothing anchored at the probed points.</span>
      )}
      {applying.map(({ anchor, readings: matched }) => (
        <ActiveAnchor key={anchor.id} anchor={anchor} align="start">
          <ReadingDots readings={matched} />
        </ActiveAnchor>
      ))}
      {others.length > 0 && (
        <>
          <button
            className="self-start text-[9px] uppercase tracking-widest text-foreground/40 transition-colors hover:text-foreground/70"
            onClick={() => setShowOthers((previous) => !previous)}
          >
            {others.length} more anchored elsewhere
          </button>
          {showOthers && (
            <div className="flex flex-wrap gap-1">
              {others.map((anchor) => (
                <span key={anchor.id} className="text-[9px] text-foreground/40">
                  {anchor.channelLabel?.label ?? "unlabelled"}
                </span>
              ))}
            </div>
          )}
        </>
      )}
      {loading && <span className="text-[9px] text-foreground/30">Loading…</span>}
    </div>
  );
};

const NO_PLACES: readonly never[] = [];

/** Nothing probed: the active layer and what it is showing. */
const ActiveLayerMetadata = memo(({ layer }: { layer: LayerState }) => {
  const { anchors: all, loading } = useLayerAnchors(layer);
  const recorded = useDatasetRecording(layer.lens.dataset.id);
  const names = useMemo(() => channelsOf(layer, all), [layer, all]);
  const anchors = useMemo(() => besides(all, Boolean(recorded)), [all, recorded]);
  const dimSelections = useLayerDimSelections(layer.id);
  if (anchors.length === 0 && !recorded) return null;
  return (
    <div className="flex min-w-0 flex-col gap-1.5 text-foreground/85">
      <SectionTitle layer={layer} recorded={Boolean(recorded?.recording?.blocks.length)} />
      {recorded && (
        <RecordedReadout
          layer={layer}
          dataset={recorded}
          places={NO_PLACES}
          dimSelections={dimSelections}
          names={names}
        />
      )}
      <AnchorMetadata layer={layer} anchors={anchors} loading={loading} />
    </div>
  );
}, sameLens);
ActiveLayerMetadata.displayName = "ActiveLayerMetadata";

/** One probed layer, resolved by id so a contrast drag elsewhere re-renders nothing here. */
const ProbedLayer = ({ layerId, readings }: { layerId: string; readings: readonly Reading[] }) => {
  const layer = useSceneStore(
    (state) => state.layers.find((candidate) => candidate.id === layerId) ?? null,
  );
  if (!layer) return null;
  return <LayerProbeMetadata layer={layer} readings={readings} />;
};

const ActiveLayer = () => {
  const selectedLayerId = useSelectionStore((state) => state.selectedLayerId);
  const dataLayerId = useViewerStore((state) => state.dataLayerId);
  // Both selectors read `layers` but return a SCALAR / the one layer: the
  // array's identity is republished by every `updateLayer`.
  const layerId = useSceneStore((state) =>
    activeMetadataLayerId(selectedLayerId, dataLayerId, state.layers),
  );
  const layer = useSceneStore((state) =>
    layerId === null
      ? null
      : (state.layers.find((candidate) => candidate.id === layerId) ?? null),
  );
  if (!layer) return null;
  return <ActiveLayerMetadata layer={layer} />;
};

export const ProbeMetadata = () => {
  const points = useViewerStore((state) => state.probePoints);
  // The SETTLED live probe, never the hot field (P17).
  const liveProbe = useViewerStore((state) => state.probeReadout);
  const dimSelections = useViewerStore((state) => state.dimSelections);
  const worldSelections = useViewerStore((state) => state.worldSelections);
  const layerAxisInstants = useViewerStore((state) => state.layerAxisInstants);
  // The live probe's layer only, as a scalar-ish selector: its lens decides
  // the axis names the live coordinates are stated in.
  const liveLayer = useSceneStore((state) =>
    liveProbe && liveProbe.strategy !== "mesh"
      ? (state.layers.find((candidate) => candidate.id === liveProbe.layerId) ?? null)
      : null,
  );

  const byLayer = useMemo(() => {
    const readings: Reading[] = points.flatMap((point) =>
      point.coords
        ? [
            {
              id: point.id,
              name: String(point.index),
              color: probePointColor(point.index),
              layerId: point.probe.layerId,
              coords: point.coords,
            },
          ]
        : [],
    );
    // Left out while it rests on a pinned place — that point already speaks for it.
    if (
      liveProbe &&
      liveLayer &&
      !points.some((point) => isSameProbePoint(point.probe, liveProbe))
    ) {
      readings.push({
        id: "live",
        name: "live",
        color: LIVE_PROBE_COLOR,
        layerId: liveProbe.layerId,
        // The frame on screen for THIS layer: a world-timed dim has no scene-wide index.
        coords: probeAxisCoords(
          liveLayer,
          liveProbe.voxelIndex,
          selectionsFor({ dimSelections, worldSelections, layerAxisInstants }, liveLayer.id),
        ),
      });
    }
    const groups = new Map<string, Reading[]>();
    for (const reading of readings) {
      const group = groups.get(reading.layerId);
      if (group) group.push(reading);
      else groups.set(reading.layerId, [reading]);
    }
    return [...groups.entries()];
  }, [points, liveProbe, liveLayer, dimSelections, worldSelections, layerAxisInstants]);

  const [planned, setPlanned] = useState<string | null>(null);
  const plan = useMemo(
    () => ({
      layerId: planned,
      toggle: (layerId: string) => setPlanned((open) => (open === layerId ? null : layerId)),
    }),
    [planned],
  );
  const close = () => setPlanned(null);

  return (
    <OpenPlan.Provider value={plan}>
      <Popover open={planned !== null} onOpenChange={(open) => !open && close()}>
        <PopoverAnchor asChild>
          <div className="flex min-w-0 flex-col gap-3">
            {byLayer.length === 0 && <ActiveLayer />}
            {byLayer.map(([layerId, readings]) => (
              <ProbedLayer key={layerId} layerId={layerId} readings={readings} />
            ))}
          </div>
        </PopoverAnchor>
        {planned !== null && (
          <ProbedPlan
            layerId={planned}
            readings={byLayer.find(([layerId]) => layerId === planned)?.[1] ?? NO_PLACES}
            onClose={close}
          />
        )}
      </Popover>
    </OpenPlan.Provider>
  );
};
