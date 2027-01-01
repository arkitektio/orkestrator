/**
 * The scene's HOST API — the second public entry, next to `Scene.tsx`.
 *
 * `Scene.tsx` is what a host RENDERS (provider, viewport, panels). This is what
 * a host workflow composed over the scene may DO and KNOW: list the layers and
 * how they are placed, preview a placement, pick a world point, read the
 * modes. Everything here must be called under a `Scene.Provider`.
 *
 * It exists so that a workflow with its own lifecycle — the interactive
 * registration workspace (`mikro/components/registration`) is the first —
 * lives OUTSIDE `scene/` and never imports `platform/`, `features/` or
 * `shell/`. The scene stays a renderer that draws what it is told; the
 * workflow owns its session, math and UI. Keep this file registration-
 * agnostic: if a name here only makes sense for one host, it belongs in that
 * host.
 *
 * Narrow on purpose. Every hook returns plain data (arrays, tuples, strings),
 * never a store, a fragment or a three.js object, so nothing behind it becomes
 * public by accident.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { computeSceneWorldBox } from "./platform/camera/sceneFit";
import { createRafCoalescer } from "@/core/data/scene/perf/rafCoalesce";
import { REMAP_BLOCK_REASON, useDisplayRemapActive } from "./platform/stores/sceneDisplayRemap";
import { hostLayersKey, toHostLayers, type HostLayer } from "./platform/model/hostLayers";
import { useModeStore, useModeStoreApi, type DisplayMode, type InteractionMode } from "./platform/stores/modeStore";
import { useSceneStore, useSceneStoreApi, type SceneLayer } from "./platform/stores/sceneStore";
import { useViewerStore, useViewerStoreApi } from "./platform/stores/viewerStore";
import { AUTO_SNAPSHOT_QUIET_MS, decideAutoSnapshot } from "./features/animation/autoSnapshotGate";
import { worldViewTriple } from "@/core/data/scene/coords/viewAxes";
import { GetSceneDocument, useWatchSceneLayersSubscription } from "@/mikro/api/graphql";
import { useMikro } from "@/mikro/api/funcs";
import { addSceneLayer, removeSceneLayer } from "@/mikro/lib/scene/sceneLayerCache";
import { useSceneEventsApi } from "./platform/events/sceneEvents";
import { usePressLedger } from "./platform/input/sceneInput";
import { followClicks } from "./platform/probe/followClicks";
import {
  drawnPayload,
  layersKey,
  layersPayload,
  pickPayload,
  dataLens,
  selectionPayload,
  type SceneAnnotationPayload,
  type SceneLayersPayload,
  type ScenePickPayload,
  type SceneSelectPayload,
} from "./platform/events/eventPayloads";
import { useRoiSelectionStoreApi } from "./features/annotations/roiSelectionStore";

export type { DisplayMode, InteractionMode };

/**
 * Renders children only once the scene's store scope is ready (and remounts
 * them per scene). Every hook below needs that scope, so a host panel living
 * in the page's sidebar — a SIBLING of the viewport, alive through every scope
 * phase — wraps itself in this.
 */
export { SceneGuard as SceneHostGuard } from "./platform/stores/sceneScope";
/** The scene's contexts carried to UI a host draws elsewhere (a stage's DOM beside its canvas). */
export { useSceneScopeBridge } from "./shell/SceneProvider";
/**
 * The id prefix of a layer no server row has (`platform/float/stagedLayerStore.ts`).
 * A host that hands the scene layers nobody saved (a previewed scene) names
 * them with it: every layer card then holds its writes instead of sending them.
 */
export { STAGED_PREFIX as UNSAVED_LAYER_PREFIX } from "./platform/float/stagedLayerStore";
/** One layer a host draws, holds or links (`sceneHostLayer.ts`). */
export { useHeldLayer, useLayerObjects, useLensLayer } from "./sceneHostLayer";
/** Its contrast, and the drawing tool (`sceneHostControls.ts`). */
export { useDrawingTool, useLayerContrast, type DrawingTool, type LayerContrast } from "./sceneHostControls";
export type SceneHostLayer = HostLayer<SceneLayer["pathToWorld"]>;
export type HostBox = { min: [number, number, number]; max: [number, number, number] };
export type ScenePick = { layerId: string; world: [number, number, number] };

/**
 * The scene's layers as a host sees them. Re-renders only when something a
 * host can see moves (`hostLayersKey`) — not on contrast ticks, and not on the
 * placement-preview frames the host itself is producing.
 */
export const useSceneHostLayers = (): SceneHostLayer[] => {
  const api = useSceneStoreApi();
  const read = useCallback(() => {
    const { sceneLayers, layers } = api.getState();
    return toHostLayers(sceneLayers, new Map(layers.map((layer) => [layer.id, layer.visible])));
  }, [api]);
  const key = useSceneStore(() => hostLayersKey(read()));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(read, [read, key]);
};

/**
 * The world every layer is placed in: its id, axes and the [x, y, z] axis
 * names of SCREEN space — the world's own triple in the view's order, since a
 * host's world-space deltas are taken on screen (`viewAxes.ts`).
 */
export const useSceneWorld = () => {
  const transformContext = useSceneStore((state) => state.transformContext);
  const world = transformContext.worldCoordinateSystem;
  const unit = useSceneStore((state) => state.spatialUnit);
  return useMemo(
    () => ({
      id: world?.id ?? null,
      name: world?.name ?? null,
      axes: (world?.axes ?? []).map((axis) => axis.name),
      spatialTriple: worldViewTriple(transformContext),
      unit,
    }),
    [world, transformContext, unit],
  );
};

/**
 * True while the scene is drawn with an axis remap (`displayRemap.ts`): every
 * length along one axis is drawn non-physically, so a host must not save a
 * position authored on it. `reason` is the sentence to show for the refusal.
 */
export const useSceneDisplayRemapBlock = (): { blocked: boolean; reason: string } => {
  const sceneId = useSceneStore((state) => state.id);
  const blocked = useDisplayRemapActive(sceneId);
  return { blocked, reason: REMAP_BLOCK_REASON };
};

export type PlacementPreviewFailure = { layerId: string; reason: string };

/**
 * Draw layers with a world-space delta on top of their server placement
 * (`sceneStore.setPlacementPreview`, COORDINATE_SYSTEMS.md §1 R1a). Session-
 * only; `clear` on unmount is the caller's job — a host that leaves a preview
 * behind leaves the scene lying about where things are.
 */
export const usePlacementPreview = () => {
  const api = useSceneStoreApi();
  const handle = useMemo(() => {
    type Request = {
      layerIds: readonly string[];
      worldDelta: readonly (readonly number[])[] | null;
      onResult?: (failures: PlacementPreviewFailure[]) => void;
    };
    const coalescer = createRafCoalescer<Request>((latest) => {
      latest.onResult?.(api.getState().setPlacementPreview(latest.layerIds, latest.worldDelta).failures);
    });
    return {
      set: (layerIds: readonly string[], worldDelta: readonly (readonly number[])[] | null) =>
        api.getState().setPlacementPreview(layerIds, worldDelta),
      /**
       * The drag path: at most ONE store write per animation frame, always with
       * the latest delta. A preview write replans the affected layers — the
       * cost class of a camera move — so pointer-rate writes would replan
       * several times per frame for positions nobody ever sees.
       */
      schedule: (request: Request) => coalescer.schedule(request),
      clear: () => {
        coalescer.cancel();
        return api.getState().setPlacementPreview([], null);
      },
      cancelScheduled: () => coalescer.cancel(),
      /** Layers currently drawn with a preview. */
      previewedLayerIds: () => Object.keys(api.getState().placementPreviewBases),
    };
  }, [api]);
  // A frame scheduled by a host that has since unmounted must not land.
  useEffect(() => () => handle.cancelScheduled(), [handle]);
  return handle;
};

export const useSceneInteractionMode = (): [InteractionMode, (mode: InteractionMode) => void] => [
  useModeStore((state) => state.interactionMode),
  useModeStore((state) => state.setInteractionMode),
];

export const useSceneDisplayMode = (): DisplayMode => useModeStore((state) => state.displayMode);

/**
 * World-space box of some layers, read at CALL time (no subscription): the
 * caller asks when it needs a pivot or a fit, not every frame. Lens-backed
 * layers only — a collection's extent lives in parquet the client has not
 * necessarily read — so null means "no box known", not "empty".
 */
export const useLayerWorldBoxGetter = () => {
  const api = useSceneStoreApi();
  return useCallback(
    (layerIds: readonly string[]): HostBox | null => {
      const wanted = new Set(layerIds);
      const box = computeSceneWorldBox(api.getState().layers.filter((layer) => wanted.has(layer.id)));
      if (!box) return null;
      return { min: [box.min.x, box.min.y, box.min.z], max: [box.max.x, box.max.y, box.max.z] };
    },
    [api],
  );
};

/**
 * World-space box of every layer the scene places, read at call time, from
 * metadata alone: known before a brick has drawn. What a stage centres on.
 */
export const useSceneWorldBoxGetter = () => {
  const api = useSceneStoreApi();
  return useCallback((): HostBox | null => {
    const box = computeSceneWorldBox(api.getState().layers);
    if (!box) return null;
    return { min: [box.min.x, box.min.y, box.min.z], max: [box.max.x, box.max.y, box.max.z] };
  }, [api]);
};

/**
 * Session-only VISIBILITY of a layer — what a host toggles to compare layers
 * (blink, solo) without it ever reaching the server. Writes the list the layer
 * actually renders from: normalized for lens-backed layers, raw for the rest
 * (`cardRegistry.tsx` explains why that distinction is load-bearing).
 *
 * Visibility only, on purpose. Opacity is not one thing across layer kinds —
 * a label layer has `opacity`, an image layer's lives per channel in its
 * render graph — so a generic "fade this layer" would silently do nothing for
 * most of them.
 */
export const useLayerSessionVisibility = () => {
  const api = useSceneStoreApi();
  return useMemo(() => {
    const set = (layerId: string, visible: boolean) => {
      const state = api.getState();
      const normalized = state.layers.find((layer) => layer.id === layerId);
      if (normalized) state.updateLayer({ ...normalized, visible });
      else state.patchSceneLayer(layerId, { visible });
    };
    const get = (layerId: string): boolean | null => {
      const state = api.getState();
      const layer =
        state.layers.find((entry) => entry.id === layerId) ??
        state.sceneLayers.find((entry) => entry.id === layerId);
      return layer ? layer.visible !== false : null;
    };
    return { set, get };
  }, [api]);
};

/**
 * Pick world points by clicking ONE layer.
 *
 * Built entirely from what the scene already has: the transient hit override
 * (`viewerStore.pickLayerId` — exactly one layer answers, the rest decline
 * without stopping propagation, `probeTargeting.ts`) and PROBE mode's click
 * probes. While `enabled`, the mode is PROBE and the override is `layerId`;
 * the mode is restored and the override cleared afterwards, so the user's
 * own pins are never touched. `worldPos` is the hit under whatever placement the
 * layer is DRAWN with, preview included.
 *
 * Known costs of riding the probe, accepted for now: the click also updates
 * the probe readout, and shift-click still saves a point annotation. Layers
 * that emit no probes (points, tracks, annotations) cannot be picked this way,
 * and `ModeCompatGuard` coerces PROBE away in a scene with no probeable layer
 * — `active` reports whether picking is actually live.
 */
export const useScenePick = (options: {
  enabled: boolean;
  layerId: string | null;
  onPick: (pick: ScenePick) => void;
}): { active: boolean } => {
  const { enabled, layerId } = options;
  const modeApi = useModeStoreApi();
  const viewerApi = useViewerStoreApi();
  const ledger = usePressLedger();
  const interactionMode = useModeStore((state) => state.interactionMode);
  const onPick = useRef(options.onPick);
  onPick.current = options.onPick;

  useEffect(() => {
    if (!enabled || !layerId) return;
    const previousMode = modeApi.getState().interactionMode;
    modeApi.getState().setInteractionMode("PROBE");
    viewerApi.getState().setPickLayerId(layerId);

    const unsubscribe = followClicks({
      viewerStore: viewerApi,
      modeStore: modeApi,
      ledger,
      onClick: (probe) => {
        if (probe.layerId === layerId && probe.worldPos) onPick.current({ layerId, world: [...probe.worldPos] });
      },
    });

    return () => {
      unsubscribe();
      if (viewerApi.getState().pickLayerId === layerId) viewerApi.getState().setPickLayerId(null);
      // Only undo OUR mode: if the user left PROBE meanwhile, that was them.
      if (modeApi.getState().interactionMode === "PROBE") {
        modeApi.getState().setInteractionMode(previousMode);
      }
    };
  }, [enabled, layerId, modeApi, viewerApi, ledger]);

  return { active: enabled && layerId !== null && interactionMode === "PROBE" };
};

export type {
  SceneAnnotationPayload,
  SceneLayersPayload,
  ScenePickPayload,
  SceneSelectPayload,
  StructureRef,
} from "./platform/events/eventPayloads";

export type SceneEventHandlers = {
  /** A shape was drawn here. `selected`: it is now the selection (not when a newer shape was saved before it). */
  onAnnotation?: (payload: SceneAnnotationPayload, told: { selected: boolean }) => void;
  /** The selection changed by the user (a draw's auto-selection is the draw's, not reported). */
  onSelect?: (payload: SceneSelectPayload) => void;
  /** A deliberate click read a voxel (probe readout, not a vertex being placed). */
  onPick?: (payload: ScenePickPayload) => void;
  /** A layer came, went, or now draws another lens. */
  onLayersChange?: (payload: SceneLayersPayload) => void;
};

/**
 * What happens in THIS mounted scene, told to a host as plain data (structure
 * references slot straight into action ports). Only the handlers passed are
 * listened for; the latest handlers are always the ones called.
 *
 * A host that runs an action on `onLayersChange` which itself writes layers is
 * told again: `added` names the new ones, so it can tell its own run's apart.
 */
export const useSceneEvents = (handlers: SceneEventHandlers): void => {
  const events = useSceneEventsApi();
  const sceneApi = useSceneStoreApi();
  const viewerApi = useViewerStoreApi();
  const modeApi = useModeStoreApi();
  const ledger = usePressLedger();
  const selectionApi = useRoiSelectionStoreApi();
  const current = useRef(handlers);
  current.current = handlers;
  // The shape a draw just auto-selected: that selection is the draw's.
  const drawn = useRef<string | null>(null);

  const wantsSelect = !!handlers.onSelect;
  const wantsPick = !!handlers.onPick;
  const wantsLayers = !!handlers.onLayersChange;

  // Always heard: the selection filter below needs to know what a draw selected.
  useEffect(
    () =>
      events.subscribeDrawn((event) => {
        const selected = event.selected !== false;
        if (selected) drawn.current = event.annotation;
        current.current.onAnnotation?.(drawnPayload(event), { selected });
      }),
    [events],
  );

  useEffect(() => {
    if (!wantsSelect) return;
    // A draw from before anyone listened excuses no selection made now.
    drawn.current = null;
    return selectionApi.subscribe((state, previous) => {
      if (state.selectedRois === previous.selectedRois) return;
      const ids = state.selectedRois.map((roi) => roi.id);
      if (ids.join(",") === previous.selectedRois.map((roi) => roi.id).join(",")) return;
      const own = drawn.current;
      drawn.current = null;
      if (ids.length === 1 && ids[0] === own) return;
      const layers = sceneApi.getState().sceneLayers;
      current.current.onSelect?.(selectionPayload(ids, dataLens(layers, viewerApi.getState().dataLayerId)));
    });
  }, [wantsSelect, selectionApi, sceneApi, viewerApi]);

  useEffect(() => {
    if (!wantsPick) return;
    return followClicks({
      viewerStore: viewerApi,
      modeStore: modeApi,
      ledger,
      onClick: (probe) => current.current.onPick?.(pickPayload(probe, sceneApi.getState().sceneLayers)),
    });
  }, [wantsPick, viewerApi, sceneApi, modeApi, ledger]);

  const key = useSceneStore((state) => layersKey(state.sceneLayers));
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    const layers = sceneApi.getState().sceneLayers;
    const previous = seen.current;
    seen.current = new Set(layers.map((layer) => layer.id));
    // The first answer is what the scene opened with, not a change.
    if (!wantsLayers || previous === null) return;
    current.current.onLayersChange?.(layersPayload(layers, previous));
  }, [key, wantsLayers, sceneApi]);
};

/** How long after subscribing the one catch-up `GetScene` is sent. */
const LIVE_SCENE_CATCH_UP_MS = 1500;

/**
 * Follow the scene as others change it: an action writing a layer or a shape
 * into it shows up here without a reload. Layers through `WatchSceneLayers`,
 * whose events carry the whole layer and are written into the cached scene
 * (`lib/scene/sceneLayerCache.ts`) — an edit in place, a create appended, a
 * delete dropped. Shapes through each annotation collection's live list.
 *
 * The subscription starts after `GetScene` answered, and the server replays
 * nothing on joining: a layer committed in between was never heard of. One
 * `GetScene` shortly after subscribing catches it up. A timer, because
 * graphql-ws acknowledges no subscription: it narrows that window, it does not
 * close it (that needs a server snapshot after the join).
 */
export const useLiveScene = (sceneId: string, enabled = true): void => {
  const client = useMikro();
  useEffect(() => {
    if (!enabled || !sceneId) return;
    const timer = window.setTimeout(() => {
      // `errorPolicy: "all"`, as every scene query: `asAffine` errors for a
      // layer that will not condense, and would otherwise discard the answer.
      // Through the cache, so the watched `GetScene` reconciles in place.
      void client
        .query({ query: GetSceneDocument, variables: { id: sceneId }, fetchPolicy: "network-only", errorPolicy: "all" })
        .catch((error: unknown) => console.warn(`Catch-up of scene ${sceneId} failed:`, error));
    }, LIVE_SCENE_CATCH_UP_MS);
    return () => window.clearTimeout(timer);
  }, [client, sceneId, enabled]);

  useWatchSceneLayersSubscription({
    variables: { scene: sceneId },
    skip: !enabled,
    // `asAffine` errors for a layer that will not condense; the layer still
    // arrives, with that field null, exactly as `GetScene` brings it.
    errorPolicy: "all",
    onData: ({ client, data }) => {
      const event = data.data?.layers;
      if (!event) return;
      // `update` needs nothing: the subscription's own write replaced the normalized layer.
      if (event.create) addSceneLayer(client.cache, sceneId, event.create);
      if (event.delete) removeSceneLayer(client.cache, sceneId, event.delete);
    },
    onError: (error) => console.error(`Live layers of scene ${sceneId} failed:`, error),
  });
};

/** The scene's annotation collections, as a stable comma-joined key (the store-selector rule). */
export const useSceneAnnotationCollections = (): string[] => {
  const key = useSceneStore((state) =>
    [
      ...new Set(
        state.sceneLayers.flatMap((layer) =>
          layer.__typename === "AnnotationLayer" && layer.annotationCollection ? [layer.annotationCollection.id] : [],
        ),
      ),
    ].join(","),
  );
  return useMemo(() => (key ? key.split(",") : []), [key]);
};

/**
 * The scene as a picture (an object URL), taken once when `wanted` and
 * everything it draws has loaded; null until then, and `"failed"` when the
 * scene could not be captured. For a host that keeps a
 * drawing of the page: the canvas itself reads as blank once its frame has
 * been presented.
 */
export const useSceneStill = (wanted: boolean): { url: string } | "failed" | null => {
  const sharp = useViewerStore((s) => s.sharp);
  const capture = useViewerStore((s) => s.captureScreenshot);
  const hasVolumetricLayers = useSceneStore((s) => s.layers.length > 0);
  const [still, setStill] = useState<{ url: string } | "failed" | null>(null);
  const taken = still !== null;

  useEffect(() => {
    if (!wanted || !capture || taken) return;
    const action = decideAutoSnapshot({ enabled: true, hasSnapshot: false, attempted: false, sharp, hasVolumetricLayers, cameraTouched: false });
    if (action === "skip") return;
    let cancelled = false;
    const timer = setTimeout(
      () =>
        void capture().then((blob) => {
          if (!cancelled) setStill(blob ? { url: URL.createObjectURL(blob) } : "failed");
        }),
      action === "shoot" ? 0 : AUTO_SNAPSHOT_QUIET_MS,
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [wanted, capture, sharp, hasVolumetricLayers, taken]);

  useEffect(() => {
    if (still === null || still === "failed") return;
    return () => URL.revokeObjectURL(still.url);
  }, [still]);
  return still;
};
