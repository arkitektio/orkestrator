import { selectionsFor } from "../../platform/model/worldSelections";
import { collectionSpatialAxes } from "../../platform/model/collectionPlacement";
import { probeAxisCoords } from "../../platform/probe/probeCoords";
import { readInfoLayers, type InfoReadContext } from "../../platform/probe/infoReadings";
import type { ProbePointLookup, ProbePointReading } from "../../platform/probe/probePoints";
import { probeSystemIdFor, readableLayerIds } from "../../platform/probe/probeTargeting";
import type { ProbeResult } from "../../platform/probe/probeTypes";
import type { useModeStoreApi } from "../../platform/stores/modeStore";
import type { useSceneStoreApi } from "../../platform/stores/sceneStore";
import type { useViewerStoreApi } from "../../platform/stores/viewerStore";
import type { useBrickStoreApi } from "../bricks/store/brickSlice";

export type ProbeStores = {
  viewerStore: ReturnType<typeof useViewerStoreApi>;
  sceneStore: ReturnType<typeof useSceneStoreApi>;
  modeStore: ReturnType<typeof useModeStoreApi>;
  brickStore: ReturnType<typeof useBrickStoreApi>;
};

/** What `readInfoLayers` reads with, off the stores NOW: every visible layer,
 * from what is resident. */
export const infoReadContext = ({
  sceneStore,
  brickStore,
}: Pick<ProbeStores, "sceneStore" | "brickStore">): InfoReadContext => {
  const bricks = brickStore.getState();
  const layers = sceneStore.getState().layers;
  return {
    layers,
    layerIds: readableLayerIds(layers),
    sampler: bricks.brickSystem,
    nodePlans: bricks.nodePlans,
  };
};

/**
 * What a probe point keeps, and pinning one — shared by the PROBE-mode click
 * (`ProbePointPinner`) and the probe menu's "Pin probe point"
 * (`menu/ProbeFloat`). Every read is event-time `getState()`, so the
 * collapsed dims are the ones on screen when it runs.
 */
export const createProbePinning = (stores: ProbeStores) => {
  const { viewerStore, sceneStore, modeStore } = stores;

  /** Where the point's attribute plans are asked. */
  const lookupFor = (probe: ProbeResult): ProbePointLookup | null => {
    const scene = sceneStore.getState();
    if (probe.strategy === "mesh") {
      const mesh = scene.sceneLayers.find((candidate) => candidate.id === probe.layerId);
      const collection = mesh?.__typename === "MeshLayer" ? mesh.collection : null;
      const instanceValue = probe.values[0]?.value;
      // No objectId yet: the layer re-publishes when it lands, and the
      // refresh fills the lookup in then.
      if (!collection || instanceValue == null) return null;
      // A store naming no slots has no coordinates to give: never a guessed order.
      const spatial = collectionSpatialAxes(collection);
      if (!spatial) return null;
      const coords: ProbePointLookup["coords"] = {};
      spatial.forEach((axis, slot) => {
        coords[axis] = probe.voxelIndex[slot];
      });
      return { systemId: collection.coordinateSystem.id, coords, instanceValue };
    }
    const layer = scene.layers.find((candidate) => candidate.id === probe.layerId);
    const systemId = layer ? probeSystemIdFor(layer) : null;
    if (!layer || !systemId) return null;
    return {
      systemId,
      coords: probeAxisCoords(layer, probe.voxelIndex, selectionsFor(viewerStore.getState(), layer.id)),
    };
  };

  /** The point in its layer's own dataset — what anchored metadata is
   * matched against; only brick-backed layers have a lens to name axes. */
  const coordsFor = (probe: ProbeResult) => {
    if (probe.strategy === "mesh") return null;
    const layer = sceneStore.getState().layers.find((candidate) => candidate.id === probe.layerId);
    return layer
      ? probeAxisCoords(layer, probe.voxelIndex, selectionsFor(viewerStore.getState(), layer.id))
      : null;
  };

  /** What the readout shows at the point: the visible layers' readings
   * (`infoReadings.ts`), or a mesh pick itself — a pick measures the mesh. */
  const readingsFor = (probe: ProbeResult): ProbePointReading[] => {
    if (probe.strategy === "mesh") return [{ probe, lookup: lookupFor(probe) }];
    return readInfoLayers(probe, infoReadContext(stores)).map((reading) => ({
      probe: reading,
      lookup: lookupFor(reading),
      coords: coordsFor(reading),
    }));
  };

  const pin = (probe: ProbeResult) => {
    const flat = modeStore.getState().displayMode === "2D";
    viewerStore
      .getState()
      .pinProbePoint(
        probe,
        lookupFor(probe),
        flat ? viewerStore.getState().currentZ : null,
        coordsFor(probe),
        readingsFor(probe),
      );
  };

  const refresh = (probe: ProbeResult) =>
    viewerStore.getState().refreshProbePoint(probe, lookupFor(probe), readingsFor(probe));

  return { lookupFor, coordsFor, readingsFor, pin, refresh };
};
