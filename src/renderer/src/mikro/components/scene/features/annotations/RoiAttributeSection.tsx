import { useEffect, useMemo, useState } from "react";
import {
  useAttributeServiceOrNull,
  useAttributesAt,
} from "@/mikro/lib/attributes/AttributeServiceProvider";
import { executeOptionsFor, selectHops } from "@/mikro/lib/attributes/attributeSelection";
import { hopMetasOf, isAnnotationSample } from "@/mikro/lib/attributes/attributeTypes";
import {
  buildRoiLookupTargets,
  roiLookupPoints,
  type RoiLookupTarget,
} from "./roiAttributeLookup";
import type { SelectedRoi } from "./roiSelectionStore";
import { HopBlocks, type HopBlock } from "../../platform/layerui/AttributeRowsSection";
import { useViewerStore } from "../../platform/stores/viewerStore";

/**
 * "What is under this ROI?" — attribute-plan rows for a selected annotation,
 * looked up at a sparse kind-aware set of representative points (see
 * `features/annotations/roiAttributeLookup.ts`) in the collection's own coordinate system.
 * One `useAttributesAt` per point keeps the lookups bounded (≤5) and
 * abortable; the service caches per point, so re-selecting is free.
 */

const RoiTargetAttributes = ({
  target,
  showLabel,
}: {
  target: RoiLookupTarget;
  showLabel: boolean;
}) => {
  const selection = useViewerStore((s) => s.attributeSelection);
  const { status, results, error } = useAttributesAt({
    systemId: target.systemId,
    coords: target.coords,
    selection,
  });

  if (status === "idle") return null;

  const label = showLabel ? (
    <span className="text-[9px] font-medium uppercase tracking-[0.1em] text-foreground/40">
      {target.label}
    </span>
  ) : null;

  if (status === "loading") {
    return (
      <div className="flex items-center gap-1.5">
        {label}
        <span className="text-[10px] text-foreground/40">…</span>
      </div>
    );
  }
  if (status === "error") {
    return (
      <div className="flex items-center gap-1.5">
        {label}
        <span className="text-[10px] text-destructive/70">{error ?? "lookup failed"}</span>
      </div>
    );
  }

  // Unreachable hops are honest absences; a system with no reachable tables
  // renders nothing at all (plansFor negative-caches the empty answer).
  const shown = results.filter((result) => result.state.status !== "unreachable");
  if (shown.length === 0) return null;

  return (
    <div className="space-y-1">
      {label}
      <HopBlocks blocks={shown.map((result) => ({ meta: result, state: result.state }))} />
    </div>
  );
};

/**
 * The shape's own rows: tables its collection keys by shape `index`, through
 * the value-known executor (a pick, like a mesh object). Only plans sampled
 * from THIS collection: a mask-keyed plan on the same system would read the
 * index as another object's id.
 */
const RoiIndexAttributes = ({
  systemId,
  collectionId,
  index,
}: {
  systemId: string;
  collectionId: string;
  index: number;
}) => {
  const service = useAttributeServiceOrNull();
  const selection = useViewerStore((s) => s.attributeSelection);
  const key = `${systemId}|${collectionId}|${index}`;
  const [found, setFound] = useState<{ key: string; blocks: HopBlock[] } | null>(null);

  useEffect(() => {
    if (!service) return;
    let stale = false;
    void (async () => {
      const plans = (await service.plansFor(systemId)).filter(
        (plan) => isAnnotationSample(plan.sample) && plan.sample.collection.id === collectionId,
      );
      const perPlan = await Promise.all(
        plans.map(async (plan): Promise<HopBlock[]> => {
          const hops = selectHops(selection, plan);
          if (hops.length === 0) return [];
          const states = await service.executePlanWithValue(plan, {}, index, {
            ...executeOptionsFor(selection, plan),
            isStale: () => stale,
          });
          if (!states) return [];
          return hopMetasOf(plan, hops).flatMap((meta) => {
            const state = states[meta.hopKey];
            return state && state.status !== "unreachable" ? [{ meta, state }] : [];
          });
        }),
      );
      if (!stale) setFound({ key, blocks: perPlan.flat() });
    })().catch((error: unknown) => {
      if (!stale) console.warn("[annotations] could not read the shape's rows:", error);
    });
    return () => {
      stale = true;
    };
  }, [service, systemId, collectionId, index, selection, key]);

  const blocks = found?.key === key ? found.blocks : [];
  if (blocks.length === 0) return null;
  return <HopBlocks blocks={blocks} />;
};

export const RoiAttributeSection = ({ roi }: { roi: SelectedRoi }) => {
  const targets = useMemo(() => {
    if (!roi.systemId) return [];
    return buildRoiLookupTargets({
      systemId: roi.systemId,
      axisNames: roi.axisNames,
      coordinates: roi.coordinates,
      points: roiLookupPoints(roi.kind, roi.vectors),
    });
  }, [roi.systemId, roi.axisNames, roi.coordinates, roi.kind, roi.vectors]);

  // A null index (a row made outside the mutations) looks nothing up: the id
  // is never a stand-in for it.
  const keyed = roi.systemId && roi.collectionId && roi.index != null;
  if (targets.length === 0 && !keyed) return null;

  const showLabels = targets.length > 1;
  return (
    <div className="mt-2 space-y-1.5">
      {keyed && (
        <RoiIndexAttributes
          systemId={roi.systemId as string}
          collectionId={roi.collectionId as string}
          index={roi.index as number}
        />
      )}
      {targets.map((target) => (
        <RoiTargetAttributes key={target.key} target={target} showLabel={showLabels} />
      ))}
    </div>
  );
};
