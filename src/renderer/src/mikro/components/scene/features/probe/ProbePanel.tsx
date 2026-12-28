import { AttributeRowsSection } from "../../platform/layerui/AttributeRowsSection";
import { useModeStore } from "../../platform/stores/modeStore";
import { useViewerStore } from "../../platform/stores/viewerStore";
import { perfMonitor } from "../../platform/perf/perfMonitor";
import { ProbeChannelValues, useProbedLayer } from "./ProbeChannelValues";
import { ProbePointList } from "./ProbePointList";
import { layerDisplayLabel } from "../../platform/layerui/layerIdentity";
import type { ProbeResult } from "../../platform/probe/probeTypes";
import { Name } from "@/core/ui/name";

/**
 * The probe panel — the top of the "Inspect" tab of the page sidebar: the probed voxel
 * with per-channel raw values and their provenance (exact vs LOD-approximate
 * vs pending), the attribute-plan rows for that pixel, the action that makes
 * the probe durable (mark it as a point annotation), and the pinned probe
 * points compared side by side. A READOUT, nothing more: which layers it
 * involves is the control bar's `LayerTargetPicker`, how it behaves
 * (strategy, threshold) is configured in `SceneSettings`.
 *
 * A sidebar tab unmounts while another tab is open, so nothing the scene
 * depends on may live here: the readout's settling, the attribute lookups for
 * the live probe, the pinning and the stale-target reconciliation are all
 * headless components of the viewport (`ProbeReadoutSettler`,
 * `AttributeProbeTracker`, `ProbePointPinner`, `StaleProbeReconciler`).
 */

/** One layer's reading: its name when there are several, its channel
 * values, and the attribute-plan rows for that pixel's object
 * (AttributeProbeTracker fills the store). */
export const ReadingBlock = ({ reading, named }: { reading: ProbeResult; named: boolean }) => {
  const layer = useProbedLayer(reading.layerId);
  return (
    <div className="space-y-1.5">
      {named && layer && (
        <Name className="text-[10px] font-medium text-foreground/60">{layerDisplayLabel(layer)}</Name>
      )}
      <ProbeChannelValues probe={reading} layer={layer} />
      <AttributeRowsSection probe={reading} />
    </div>
  );
};

export const ProbePanel = () => {
  perfMonitor.countRender("ProbePanel"); // no-op unless a perf recording is armed
  const inProbeMode = useModeStore((s) => s.interactionMode === "PROBE");
  const probeFollowsCursor = useModeStore((s) => s.probeFollowsCursor);
  // The SETTLED snapshot, never the hot `probedCoordinate`: that changes once
  // per voxel crossing (≈ once per frame while sweeping) and this is a React
  // subtree — P17. `ProbeReadoutSettler` publishes this once the cursor rests,
  // flushing immediately for clicks, retractions and target changes.
  const isProbed = useViewerStore((s) => s.probeReadout !== null || s.probePoints.length > 0);

  // The tab (`SceneProbeSidebar`) owns the scroll and the padding.
  if (isProbed) return <ProbePointList />;
  return (
    <p className="text-xs text-muted-foreground">
      {inProbeMode
        ? `${probeFollowsCursor ? "Hover a layer to read it. " : ""}Click to pin a point here. Shift+click to drop a point annotation instead.`
        : "Hold P over the scene to probe it, and click to pin a point here."}
    </p>
  );
};
