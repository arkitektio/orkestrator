import { useCallback, useMemo, useState } from "react";
import {
  BoxIcon,
  CropIcon,
  DatabaseIcon,
  GitForkIcon,
  InfoIcon,
  LayersIcon,
  PinIcon,
  SquareIcon,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";

import { StatusPage } from "@/core/layout/fallbacks/StatusPage";
import { classifyError } from "@/core/layout/fallbacks/classifyError";
import { RetryButton } from "@/core/layout/fallbacks/statusActions";
import type { SmartSectionSelection } from "@/core/smart/extensions/section";
import type { SmartContextProps } from "@/core/smart/extensions/types";
import { structure } from "@/core/smart/structure";
import { useMikro } from "@/mikro/api/funcs";
import {
  LineageNodeKind,
  useGetSlicedDescriptorsQuery,
  useSceneDerivedDetailsQuery,
  useSceneDerivedQuery,
} from "@/mikro/api/graphql";
import { detailIds, nodeKey, type ChildDetail } from "@/mikro/forms/addLayer/derived";
import { lensRegistry } from "@/mikro/lib/lenses/lensRegistry";

import { FloatMenu, type FloatMenuEntry, type PaneEntry } from "../../platform/float/FloatMenu";
import { FloatRunMenu } from "../../platform/float/FloatRunMenu";
import { layerDisplayLabel } from "../../platform/layerui/layerIdentity";
import { useSceneStore, useSceneStoreApi } from "../../platform/stores/sceneStore";
import { DerivedGroup } from "../staging/DerivedItem";
import { ResidentItem } from "../staging/DerivedResidents";
import { LAYER_DERIVED_DOWN, layerDerived, layerDerivedCount, type LayerDerived } from "./layerDerived";
import { scopedSelectionAt, type LayerRunSnapshot } from "./layerRunSnapshot";
import {
  ARRAY_LENS_IDENTIFIER,
  cutSize,
  keptAxes,
  pinSummary,
  runLensLabel,
  runLensObject,
  runPhrase,
  type KeptAxis,
  type LayerRunSelection,
  type RunKind,
  type RunScope,
} from "./layerRunTarget";

/**
 * Only what RUNS on the lens: it is not made yet, so nothing that would open,
 * share or delete it by id belongs here. By id, as strings — the sections are
 * rekuest's and kabinet's, each behind its own guard.
 */
const RUN_SECTIONS: SmartSectionSelection = {
  only: ["rekuest.shortcuts", "rekuest.actions", "kabinet.definitions"],
};

const RUN_SCOPES: readonly RunScope[] = ["view", "channel", "everything"];

const KIND_TITLE: Record<RunKind, string> = {
  slice: "This slice",
  selection: "This selection",
  channel: "This channel",
  everything: "Everything",
};

const KIND_ICON: Record<RunKind, LucideIcon> = {
  slice: SquareIcon,
  selection: BoxIcon,
  channel: LayersIcon,
  everything: DatabaseIcon,
};

/** What a scope's cut is called, as a row or a title ("This slice"). */
export const layerRunTitle = (kind: RunKind): string => KIND_TITLE[kind];
export const layerRunIcon = (kind: RunKind): LucideIcon => KIND_ICON[kind];

type ScopedSelections = Record<RunScope, LayerRunSelection | null>;

/** One layer's cuts at a snapshot, and what to call them. */
export type LayerRunCut = {
  selections: ScopedSelections;
  /** The view's cut: what the menu is about, its summary and Details. */
  view: LayerRunSelection;
  layerName: string;
  datasetName: string | null;
};

/**
 * `layerId` cut at `snapshot` in every scope at once, or null when it shows
 * nothing there (or left the scene). A STRING subscription: a layer edit (a
 * contrast drag) replaces the layer object per tick, but rarely changes a
 * cut — this re-renders only then.
 */
export const useLayerRunCut = (layerId: string, snapshot: LayerRunSnapshot): LayerRunCut | null => {
  const selectionsKey = useSceneStore((s) => {
    const layer = s.layers.find((candidate) => candidate.id === layerId);
    return layer ? JSON.stringify(RUN_SCOPES.map((scope) => scopedSelectionAt(layer, snapshot, scope))) : null;
  });
  const layerName = useSceneStore((s) => {
    const layer = s.layers.find((candidate) => candidate.id === layerId);
    return layer ? layerDisplayLabel(layer) : null;
  });
  const datasetName = useSceneStore(
    (s) => s.layers.find((candidate) => candidate.id === layerId)?.lens.dataset.name ?? null,
  );
  return useMemo(() => {
    if (!selectionsKey || !layerName) return null;
    const [view, channel, everything] = JSON.parse(selectionsKey) as (LayerRunSelection | null)[];
    if (!view) return null;
    return { selections: { view, channel, everything }, view, layerName, datasetName };
  }, [selectionsKey, layerName, datasetName]);
};

/**
 * What runs on what was on screen at a click (the probe menu's layer row,
 * `features/probe/menu/ProbeFloat`): a lens of the layer, not made yet —
 * "this slice" in 2D, "this selection" in 3D (the volume, or the crop box).
 * A short menu, nested in the probe menu's pane:
 *
 * - **Run on this slice / channel / everything**: the actions that take that
 *   lens, as tiles. mikro says what the lens would provide
 *   (`ArrayDataset.descriptorsSliced`), so a port's `Requires` narrows the
 *   list as on a real lens; the lens is made when an action runs
 *   (`materialize`), as "On the crop to this shape" makes its crop.
 * - **Derived**: what was made from the layer's dataset (a mask, a
 *   projection, its measurements, its surfaces), each stageable, as a shape's
 *   menu lists what was made from the shape.
 * - **Details**: what the cut keeps along every axis.
 *
 * What a run returns is staged under the float that holds this (its
 * `FloatStagingScope`), and listed at that float's root.
 */
export const LayerRunMenu = ({
  layerId,
  cut,
  typed,
}: {
  layerId: string;
  cut: LayerRunCut;
  /** What was typed on the menu above: opens the view's Run with it. */
  typed?: string;
}) => {
  const [pane, setPane] = useState<string | null>(typed ? runPaneId("view") : null);
  return (
    <LayerRunFloatMenu
      layerId={layerId}
      layerName={cut.layerName}
      datasetName={cut.datasetName}
      selections={cut.selections}
      view={cut.view}
      pane={pane}
      onPaneChange={setPane}
      initialEntry={typed ? { typed } : undefined}
    />
  );
};

/** The pane id of a scope's Run row. */
const runPaneId = (scope: RunScope) => `run-${scope}`;

const LayerRunFloatMenu = ({
  layerId,
  layerName,
  datasetName,
  selections,
  view,
  pane,
  onPaneChange,
  initialEntry,
}: {
  layerId: string;
  layerName: string;
  datasetName: string | null;
  selections: ScopedSelections;
  /** The view's cut: what the float is about, its summary and Details. */
  view: LayerRunSelection;
  pane: string | null;
  onPaneChange: (pane: string | null) => void;
  initialEntry?: PaneEntry;
}) => {
  const sceneApi = useSceneStoreApi();
  const spatialKey = useSceneStore((s) => {
    const layer = s.layers.find((candidate) => candidate.id === layerId);
    return layer ? `${layer.xAxis ?? ""}|${layer.yAxis ?? ""}|${layer.zAxis ?? ""}` : "";
  });
  const spatial = spatialKey.split("|").map((axis) => axis || null);
  // Read once per cut: the dataset does not change under an open float.
  const kept = useMemo(() => {
    const layer = sceneApi.getState().layers.find((candidate) => candidate.id === layerId);
    return layer ? keptAxes(view, layer.lens.dataset) : [];
  }, [sceneApi, layerId, view]);
  const size = cutSize(kept, spatial);
  // Asked here, once, so the row can say how much its pane holds.
  const datasetId = useSceneStore(
    (s) => s.layers.find((candidate) => candidate.id === layerId)?.lens.dataset.id ?? null,
  );
  const derived = useLayerDerived(datasetId);

  // One Run row per scope the layer has here, the view's first: a layer
  // drawing several channels has no "this channel" row.
  const runRows: FloatMenuEntry[] = RUN_SCOPES.flatMap((scope) => {
    const selection = selections[scope];
    if (!selection) return [];
    // What tells the rows apart: the cut's size, the channel's index, the dataset.
    const hint = scope === "view" ? size : scope === "channel" ? pinSummary(selection.pins) : "all channels";
    return [
      {
        id: runPaneId(scope),
        label: `Run on ${runPhrase(selection.kind)}`,
        icon: KIND_ICON[selection.kind],
        hint: hint ?? undefined,
        content: ({ typed }: { typed?: string }) => (
          <div className="px-1.5 pb-2 pt-1.5">
            <RunPane
              layerName={layerName}
              datasetName={datasetName}
              selection={selection}
              autoFocus={!!typed}
              initialSearch={typed}
            />
          </div>
        ),
      },
    ];
  });

  const entries: FloatMenuEntry[] = [
    ...runRows,
    {
      id: "derived",
      label: "Derived",
      icon: GitForkIcon,
      hint: derived.data ? layerDerivedCount(derived.data) : "…",
      content: () => <DerivedPane derived={derived} />,
    },
    {
      id: "details",
      label: "Details",
      icon: InfoIcon,
      hint: `${kept.length} axes`,
      content: () => <KeptAxes kept={kept} />,
    },
  ];

  const pins = pinSummary(view.pins);
  const facts = [
    pins && { icon: PinIcon, text: pins, title: "Pinned to" },
    view.cropped && { icon: CropIcon, text: "crop box", title: "Cut to the crop box" },
  ].filter((fact): fact is { icon: LucideIcon; text: string; title: string } => !!fact);

  return (
    <FloatMenu
      entries={entries}
      pane={pane}
      onPaneChange={onPaneChange}
      // Typing on the root searches what runs on the view's cut.
      typeTo={runPaneId("view")}
      // Opened from the probe menu's row: the keyboard is this menu's.
      autoFocus
      initialEntry={initialEntry}
      summary={
        facts.length > 0 ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {facts.map((fact) => (
              <span key={fact.title} className="flex min-w-0 items-center gap-1" title={fact.title}>
                <fact.icon className="h-3 w-3 shrink-0" />
                <span className="truncate tabular-nums">{fact.text}</span>
              </span>
            ))}
          </div>
        ) : undefined
      }
    />
  );
};

type LayerDerivedState = { data: LayerDerived | null; error?: unknown; retry: () => void };

/**
 * What was made from the layer's dataset: the server's lineage walk from it
 * (the one the scene's "Add derived" reads), and each child's whole lens, the
 * thing staging draws. `cache-and-network`: the usual reason to open the
 * float twice is that something was just made.
 */
const useLayerDerived = (datasetId: string | null): LayerDerivedState => {
  const starts = useMemo(() => (datasetId ? [{ kind: LineageNodeKind.Dataset, id: datasetId }] : []), [datasetId]);
  const walk = useSceneDerivedQuery({
    variables: { starts, down: LAYER_DERIVED_DOWN },
    skip: starts.length === 0,
    fetchPolicy: "cache-and-network",
  });
  const descendants = walk.data?.descendants;
  const ids = useMemo(() => detailIds(descendants ?? []), [descendants]);
  const detailsQuery = useSceneDerivedDetailsQuery({
    variables: {
      ...ids,
      hasDatasets: ids.datasets.length > 0,
      hasTables: ids.tables.length > 0,
      hasMeshes: ids.meshes.length > 0,
      hasNetworks: ids.networks.length > 0,
      hasAnnotations: ids.annotations.length > 0,
    },
    skip: !descendants,
    fetchPolicy: "cache-and-network",
  });
  // Only what staging needs: the whole lens of a dataset or a surface.
  const details = useMemo(() => {
    const data = detailsQuery.data;
    if (!data) return null;
    const map = new Map<string, ChildDetail>();
    for (const row of data.arrayDatasets ?? []) {
      map.set(nodeKey("DATASET", row.id), { wholeLens: row.fullLens?.id ?? null, space: null });
    }
    for (const row of data.meshCollections ?? []) {
      map.set(nodeKey("MESH_COLLECTION", row.id), { wholeLens: row.fullLens?.id ?? null, space: null });
    }
    return map;
  }, [detailsQuery.data]);
  const data = useMemo(() => (descendants ? layerDerived(descendants, details) : null), [descendants, details]);
  const refetchWalk = walk.refetch;
  const refetchDetails = detailsQuery.refetch;
  const retry = useCallback(() => {
    void refetchWalk();
    void refetchDetails();
  }, [refetchWalk, refetchDetails]);
  return { data, error: walk.error ?? detailsQuery.error, retry };
};

/** Derived: what was made from the layer's dataset, as a shape's card lists what was made from it. */
const DerivedPane = ({ derived }: { derived: LayerDerivedState }) => {
  const { data } = derived;
  if (!data) {
    return derived.error ? (
      <StatusPage
        variant="compact"
        icon={TriangleAlert}
        tone="warning"
        title="Could not read what was made from this"
        description={classifyError(derived.error as Error).message}
        actions={<RetryButton onRetry={derived.retry} />}
      />
    ) : (
      <p className="px-3 py-3 text-xs text-muted-foreground" aria-busy>
        Looking for derived data…
      </p>
    );
  }
  if (layerDerivedCount(data) === 0) {
    return <p className="px-3 py-3 text-xs text-muted-foreground">Nothing made from this image yet.</p>;
  }
  return (
    <div className="flex flex-col px-1.5 pb-2">
      {data.direct.length > 0 && (
        <DerivedGroup caption="From this image">
          {data.direct.map((resident) => (
            <ResidentItem key={`${resident.__typename}:${resident.id}`} resident={resident} />
          ))}
        </DerivedGroup>
      )}
      {data.further.length > 0 && (
        <DerivedGroup caption="Further down">
          {data.further.map((resident) => (
            <ResidentItem key={`${resident.__typename}:${resident.id}`} resident={resident} />
          ))}
        </DerivedGroup>
      )}
      {data.more && <p className="px-2.5 pt-1.5 text-[11px] text-muted-foreground">More lies below these.</p>}
    </div>
  );
};

/** Run: what takes the lens of the cut, asked of mikro before it is made. */
const RunPane = ({
  layerName,
  datasetName,
  selection,
  autoFocus,
  initialSearch,
}: {
  layerName: string;
  datasetName: string | null;
  selection: LayerRunSelection;
  autoFocus: boolean;
  initialSearch?: string;
}) => {
  const { data, previousData, error, refetch } = useGetSlicedDescriptorsQuery({
    variables: { dataset: selection.datasetId, slices: selection.slices },
    // Stored descriptors: one answer per slice, not one per opening of the float.
    fetchPolicy: "cache-first",
  });
  // Picking another layer asks again; this one's tiles stay meanwhile.
  const descriptors = data?.arrayDataset.descriptorsSliced ?? (data ? null : previousData?.arrayDataset.descriptorsSliced);

  if (error) {
    return (
      <StatusPage
        variant="compact"
        icon={TriangleAlert}
        tone="warning"
        title={`Could not read ${runPhrase(selection.kind)}`}
        description={classifyError(error).message}
        actions={<RetryButton onRetry={() => refetch()} />}
      />
    );
  }
  if (descriptors === undefined) {
    return <p className="px-2 py-1 text-xs text-muted-foreground">Loading…</p>;
  }
  if (descriptors === null) {
    return (
      <p className="px-2 py-1 text-xs text-muted-foreground">
        {runPhrase(selection.kind).replace(/^./, (c) => c.toUpperCase())} lies outside {layerName}.
      </p>
    );
  }
  return (
    <RunActions
      layerName={layerName}
      datasetName={datasetName}
      selection={selection}
      descriptors={descriptors}
      autoFocus={autoFocus}
      initialSearch={initialSearch}
    />
  );
};

const RunActions = ({
  layerName,
  datasetName,
  selection,
  descriptors,
  autoFocus,
  initialSearch,
}: {
  layerName: string;
  datasetName: string | null;
  selection: LayerRunSelection;
  descriptors: unknown;
  autoFocus: boolean;
  initialSearch?: string;
}) => {
  const client = useMikro();
  const label = runLensLabel(selection, layerName, datasetName);
  const virtual = useMemo(() => runLensObject(selection, label, descriptors), [selection, label, descriptors]);
  const objects = useMemo(() => [virtual], [virtual]);

  // Awaited by every run path. The registry keeps one mutation per selection
  // (and forgets a failed one), so a second run on the same slice reuses the
  // lens — the server hands the same row back for the same cut anyway.
  const materialize = useCallback<NonNullable<SmartContextProps["materialize"]>>(async () => {
    let id: string;
    try {
      id = await lensRegistry(client).ensureArrayLens(selection.datasetId, selection.slices);
    } catch (error) {
      throw new Error(`Could not make the lens of ${runPhrase(selection.kind)}: ${classifyError(error).message}`);
    }
    return {
      objects: [structure(ARRAY_LENS_IDENTIFIER, id, { label: virtual.label, descriptors: virtual.descriptors })],
      partners: [],
    };
  }, [client, selection, virtual]);

  return (
    <FloatRunMenu
      objects={objects}
      partners={[]}
      sections={RUN_SECTIONS}
      materialize={materialize}
      // The pane's title already says what it runs on.
      line={null}
      searchPlaceholder={`Run on ${runPhrase(selection.kind)}…`}
      emptyText={`Nothing runs on ${runPhrase(selection.kind)}`}
      autoFocus={autoFocus}
      initialSearch={initialSearch}
      // A finished run leaves the float open: what it returns is staged here.
      onDone={() => {}}
    />
  );
};

/** Details: every axis of the dataset, and what the cut keeps of it. */
const KeptAxes = ({ kept }: { kept: readonly KeptAxis[] }) => (
  <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 px-3 pb-2 pt-1 text-xs tabular-nums">
    {kept.map((axis) => (
      <div key={axis.axis} className="contents">
        <span className="font-medium">{axis.axis}</span>
        <span className="text-muted-foreground">
          {axis.count === axis.extent && axis.step === 1
            ? `all ${axis.extent}`
            : axis.count === 1
              ? `${axis.start} of ${axis.extent}`
              : `${axis.start}–${axis.stop - 1}${axis.step > 1 ? ` every ${axis.step}` : ""} of ${axis.extent}`}
        </span>
      </div>
    ))}
  </div>
);
