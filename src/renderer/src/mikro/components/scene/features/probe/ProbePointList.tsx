import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/core/ui/button";
import { ProbeTime } from "./ProbeTime";
import {
  useAttributeServiceOrNull,
  useAttributesAt,
} from "@/mikro/lib/attributes/AttributeServiceProvider";
import { executeOptionsFor, selectHops } from "@/mikro/lib/attributes/attributeSelection";
import { hopMetasOf } from "@/mikro/lib/attributes/attributeTypes";
import { ComparedHopBlock } from "../../platform/layerui/AttributeComparisonViews";
import { AttributeRowsSection, type HopBlock } from "../../platform/layerui/AttributeRowsSection";
import {
  compareHopBlocks,
  type ComparedPoint,
} from "../../platform/layerui/attributeComparison";
import {
  LIVE_PROBE_COLOR,
  isSameProbePoint,
  probePointColor,
  type ProbePoint,
  type ProbePointLookup,
} from "../../platform/probe/probePoints";
import { isSameProbeKey } from "../../platform/probe/probeTypes";
import { useSceneStore } from "../../platform/stores/sceneStore";
import { useViewerStore } from "../../platform/stores/viewerStore";
import { useCreateSceneAnnotation } from "../annotations/useCreateSceneAnnotation";
import { layerDisplayLabel } from "../../platform/layerui/layerIdentity";
import { probeTable, type ProbeReading, type TableLayer } from "./probeTable";
import { ProbeTableView } from "./ProbeTableView";

/**
 * The pinned probe points and the live probe — COMPARED, not listed.
 *
 * One table has a row per place and a column per channel (`probeTable.ts`).
 * Below it everything else they share is one block with a column per point:
 * the rows of a table, the entries of a matrix, and the lines of an array
 * drawn over each other
 * (`platform/layerui/attributeComparison.ts` decides what merges). Three
 * points on three cells is one table and one plot, not three of each.
 *
 * The LIVE probe sits in with them as the last row, "live" (alone, the only one), so what is under
 * the cursor reads against what was pinned; it is left out while it rests on
 * a place that is already a point.
 *
 * A point's values and rows are its READINGS — one per visible layer at the
 * click (`ProbePointReading`) — so the blocks group by layer, not by the
 * layer the click happened to hit. Each reading asks the shared attribute
 * service about ITSELF, at the coordinates frozen when it was pinned
 * (`ProbePointLookup`) — the live readout's `probedAttributes` slots follow
 * the cursor.
 * The headless lookups below report what settled; the service caches per
 * point, so a click the hover already answered costs nothing.
 */

type Lookup =
  | { status: "loading" }
  | { status: "error"; error: string }
  | { status: "ready"; blocks: readonly HopBlock[] };

type Report = (pointId: string, lookup: Lookup | null) => void;

const LOADING: Lookup = { status: "loading" };

const useReport = (pointId: string, lookup: Lookup, report: Report) => {
  useEffect(() => report(pointId, lookup), [pointId, lookup, report]);
  useEffect(() => () => report(pointId, null), [pointId, report]);
};

/** A voxel point: the plans sample their field array at the coordinates. */
const VoxelPointLookup = ({
  pointId,
  lookup,
  report,
}: {
  pointId: string;
  lookup: ProbePointLookup;
  report: Report;
}) => {
  const selection = useViewerStore((s) => s.attributeSelection);
  const { status, results, error } = useAttributesAt({
    systemId: lookup.systemId,
    coords: lookup.coords,
    selection,
  });
  const settled = useMemo<Lookup>(() => {
    if (status === "error") return { status: "error", error: error ?? "lookup failed" };
    if (status !== "ready") return LOADING;
    return {
      status: "ready",
      blocks: results.map((result) => ({ meta: result, state: result.state })),
    };
  }, [status, results, error]);
  useReport(pointId, settled, report);
  return null;
};

/**
 * A mesh pick: the instance id IS the field value, so the plans run through
 * the value-known executor — there is no array to sample at a mesh vertex.
 */
const MeshPointLookup = ({
  pointId,
  lookup,
  instanceValue,
  report,
}: {
  pointId: string;
  lookup: ProbePointLookup;
  instanceValue: number;
  report: Report;
}) => {
  const service = useAttributeServiceOrNull();
  const selection = useViewerStore((s) => s.attributeSelection);
  const [settled, setSettled] = useState<Lookup>(LOADING);

  useEffect(() => {
    if (!service) return;
    let stale = false;
    setSettled(LOADING);
    void (async () => {
      const plans = await service.plansFor(lookup.systemId);
      const blocks = await Promise.all(
        plans.map(async (plan): Promise<HopBlock[]> => {
          const hops = selectHops(selection, plan);
          if (hops.length === 0) return [];
          const states = await service.executePlanWithValue(plan, lookup.coords, instanceValue, {
            ...executeOptionsFor(selection, plan),
            isStale: () => stale,
          });
          if (!states) return [];
          return hopMetasOf(plan, hops).flatMap((meta) => {
            const hopState = states[meta.hopKey];
            return hopState ? [{ meta, state: hopState }] : [];
          });
        }),
      );
      if (!stale) setSettled({ status: "ready", blocks: blocks.flat() });
    })().catch((error: unknown) => {
      if (stale) return;
      setSettled({
        status: "error",
        error: error instanceof Error ? error.message : "attribute lookup failed",
      });
    });
    return () => {
      stale = true;
    };
  }, [service, lookup, instanceValue, selection]);

  useReport(pointId, settled, report);
  return null;
};

const comparedPoint = (point: ProbePoint): ComparedPoint => ({
  id: point.id,
  index: point.index,
  color: probePointColor(point.index),
});

const LIVE_POINT: ComparedPoint = { id: "live", index: 0, color: LIVE_PROBE_COLOR, label: "live" };

/** A reading's lookup slot: a point has one per layer it read. */
const lookupId = (pointId: string, layerId: string) => `${pointId}|${layerId}`;

/** A point's lookups as its row says them: loading while any is, else
 * failed if any did. */
const pointLookup = (
  point: ProbePoint,
  lookups: Readonly<Record<string, Lookup>>,
): Lookup | undefined => {
  const mine = point.readings.flatMap((reading) => {
    const lookup = lookups[lookupId(point.id, reading.probe.layerId)];
    return lookup ? [lookup] : [];
  });
  return (
    mine.find((lookup) => lookup.status === "loading") ??
    mine.find((lookup) => lookup.status === "error") ??
    mine[0]
  );
};

/** What the table says of the scene's layers, by value: a contrast drag (a new layer per tick) changes nothing. */
const useTableLayers = (): readonly TableLayer[] => {
  const key = useSceneStore((s) =>
    JSON.stringify(
      s.layers.map((layer): TableLayer => ({
        id: layer.id,
        name: layerDisplayLabel(layer),
        dataset: layer.lens.dataset.id,
        datasetName: layer.lens.dataset.name ?? "",
        labels: layer.channels.map((node) => [node.intensityIndex, node.label ?? ""]),
      })),
    ),
  );
  return useMemo(() => JSON.parse(key) as TableLayer[], [key]);
};

export const ProbePointList = () => {
  const points = useViewerStore((s) => s.probePoints);
  const clearProbePoints = useViewerStore((s) => s.clearProbePoints);
  const [lookups, setLookups] = useState<Readonly<Record<string, Lookup>>>({});
  const report = useCallback<Report>((pointId, lookup) => {
    setLookups((current) => {
      if (lookup === null) {
        if (!(pointId in current)) return current;
        const { [pointId]: _removed, ...rest } = current;
        return rest;
      }
      return current[pointId] === lookup ? current : { ...current, [pointId]: lookup };
    });
  }, []);

  // The SETTLED live probe (never the hot field, P17), its info readings
  // and the rows the tracker resolved for them.
  const liveProbe = useViewerStore((s) => s.probeReadout);
  const liveInfo = useViewerStore((s) => s.probeInfo);
  const liveAttributes = useViewerStore((s) => s.probedAttributes);
  const setProbedCoordinate = useViewerStore((s) => s.setProbedCoordinate);
  const { createPointAnnotation } = useCreateSceneAnnotation();
  const removeProbePoint = useViewerStore((s) => s.removeProbePoint);
  const live =
    liveProbe && !points.some((point) => isSameProbePoint(point.probe, liveProbe))
      ? liveProbe
      : null;
  const liveReadings = useMemo(
    () => (live === null ? [] : live.strategy === "mesh" ? [live] : liveInfo),
    [live, liveInfo],
  );

  /** One per point (and the live probe), at the HIT: the table's rows. */
  const columns = useMemo<readonly ProbeReading[]>(
    () => [
      ...points.map((point) => ({ point: comparedPoint(point), probe: point.probe })),
      ...(live ? [{ point: LIVE_POINT, probe: live }] : []),
    ],
    [points, live],
  );

  /** One per point per layer read: its values. */
  const readings = useMemo<readonly ProbeReading[]>(
    () => [
      ...points.flatMap((point) =>
        point.readings.map((reading) => ({ point: comparedPoint(point), probe: reading.probe })),
      ),
      ...liveReadings.map((probe) => ({ point: LIVE_POINT, probe })),
    ],
    [points, liveReadings],
  );

  const layers = useTableLayers();
  const table = useMemo(() => probeTable(columns, readings, layers), [columns, readings, layers]);

  const compared = useMemo(() => {
    const pinned = points.flatMap((point) => {
      const blocks = point.readings.flatMap((reading) => {
        const lookup = lookups[lookupId(point.id, reading.probe.layerId)];
        return lookup?.status === "ready" ? lookup.blocks : [];
      });
      return blocks.length > 0 ? [{ point: comparedPoint(point), blocks }] : [];
    });
    const liveBlocks: HopBlock[] = liveReadings.flatMap((reading) => {
      const attributes = liveAttributes[reading.layerId];
      if (!attributes || !isSameProbeKey(reading, attributes.key)) return [];
      return Object.keys(attributes.byPlan).flatMap((hopKey) => {
        const meta = attributes.planMeta[hopKey];
        return meta ? [{ meta, state: attributes.byPlan[hopKey] }] : [];
      });
    });
    return compareHopBlocks(
      liveBlocks.length > 0 ? [...pinned, { point: LIVE_POINT, blocks: liveBlocks }] : pinned,
    );
  }, [points, lookups, liveReadings, liveAttributes]);

  if (columns.length === 0) return null;
  const notLoaded = readings.some((reading) => reading.probe.provenance.source === "pending");
  const clear = () => {
    clearProbePoints();
    setProbedCoordinate(null);
  };

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex min-h-6 items-center justify-between gap-3">
        <h3 className="text-xs font-semibold">
          {points.length === 0 ? "Probe" : points.length === 1 ? "1 point" : `${points.length} points`}
        </h3>
        <div className="flex">
          {liveProbe && (
            <Button
              variant="ghost"
              size="xs"
              className="text-muted-foreground"
              disabled={!liveProbe.worldPos}
              title="Create a point annotation where the probe is"
              onClick={() =>
                liveProbe.worldPos && createPointAnnotation(liveProbe.worldPos, liveProbe.layerId)
              }
            >
              Mark point
            </Button>
          )}
          <Button variant="ghost" size="xs" className="text-muted-foreground" onClick={clear}>
            Clear
          </Button>
        </div>
      </div>

      {points.flatMap((point) =>
        point.readings.map(({ probe, lookup }) => {
          const id = lookupId(point.id, probe.layerId);
          return lookup === null ? null : lookup.instanceValue !== undefined ? (
            <MeshPointLookup
              key={id}
              pointId={id}
              lookup={lookup}
              instanceValue={lookup.instanceValue}
              report={report}
            />
          ) : (
            <VoxelPointLookup key={id} pointId={id} lookup={lookup} report={report} />
          );
        }),
      )}

      <ProbeTableView
        table={table}
        note={({ point: { id }, hit }) => {
          const point = points.find((candidate) => candidate.id === id);
          const lookup = point && pointLookup(point, lookups);
          return (
            <>
              {/* A pinned point keeps the frame it was pinned on; the live one follows the slider. */}
              <ProbeTime layerId={hit.layerId} coords={point?.coords} compact />
              {lookup?.status === "loading" && <span className="text-muted-foreground">…</span>}
              {lookup?.status === "error" && (
                <span className="text-destructive/70" title={lookup.error}>
                  lookup failed
                </span>
              )}
            </>
          );
        }}
        onRemove={({ point: { id } }) =>
          // The live probe follows the cursor: there is nothing to remove.
          points.some((point) => point.id === id) ? () => removeProbePoint(id) : undefined
        }
      />
      {readings.length === 0 && (
        <p className="text-xs text-muted-foreground">No visible layer reaches this point.</p>
      )}
      {notLoaded && (
        <span className="block text-[11px] text-muted-foreground">
          Some of the data was not loaded yet when it was read. Click there again to read it.
        </span>
      )}

      {/* Compared once there is something to compare; the live probe alone just says its rows. */}
      {points.length === 0
        ? liveReadings.map((probe) => <AttributeRowsSection key={probe.layerId} probe={probe} />)
        : compared.map((hop) => <ComparedHopBlock key={hop.key} hop={hop} />)}
    </div>
  );
};
