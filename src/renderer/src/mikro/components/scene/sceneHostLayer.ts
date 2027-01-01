/**
 * The part of the host API that is about ONE layer: draw a lens nobody saved a
 * layer for, hold a layer's visibility and opacity, and link the objects in it
 * to a value outside. Re-exported by `sceneHost.ts`, whose rules it keeps:
 * called under a `SceneHostGuard`, plain data out.
 */
import { useEffect, useId, useRef, useState } from "react";

import { useMeshStore } from "./features/meshes/store/meshSlice";
import { useStaging, type StageSource } from "./features/staging/useStaging";
import { isStagedLayerId, useStagedLayersStore, useStagedLayersStoreApi } from "./platform/float/stagedLayerStore";
import { usePressLedger } from "./platform/input/sceneInput";
import { followClicks } from "./platform/probe/followClicks";
import { useModeStoreApi } from "./platform/stores/modeStore";
import { useSceneStore, useSceneStoreApi } from "./platform/stores/sceneStore";
import { useViewerStoreApi } from "./platform/stores/viewerStore";

export type LensLayer =
  | { status: "loading"; layerId: null }
  | { status: "drawn"; layerId: string }
  | { status: "unplaceable"; layerId: null }
  | { status: "failed"; layerId: null; reason: string };

const LOADING: LensLayer = { status: "loading", layerId: null };

/**
 * The scene's layer over `source`: the saved one if it has one, else an unsaved
 * one drawn for as long as the caller is mounted. A new source replaces the old
 * only once it can be drawn, so a rerun does not blink.
 */
export const useLensLayer = (source: StageSource | null): LensLayer => {
  const owner = useId();
  const { stage } = useStaging();
  const stagedApi = useStagedLayersStoreApi();
  const kind = source?.kind;
  const lens = source?.lens;
  const saved = useSceneStore(
    (state) =>
      state.sceneLayers.find(
        (layer) => !isStagedLayerId(layer.id) && "lens" in layer && (layer.lens as { id?: string } | null)?.id === lens,
      )?.id ?? null,
  );
  const staged = useStagedLayersStore(
    (state) => state.entries.find((entry) => entry.source === lens)?.key ?? null,
  );
  const [problem, setProblem] = useState<{ lens: string; result: LensLayer } | null>(null);
  const wanted = useRef<string | null>(null);
  // One at a time: two stagings of one lens would each find the other missing.
  const queue = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    const mine = () => stagedApi.getState().entries.filter((entry) => entry.owner === owner);
    const dropAllBut = (keep: string | null) =>
      stagedApi.getState().discard(mine().filter((entry) => entry.source !== keep).map((entry) => entry.key));

    if (!lens || !kind || saved) {
      wanted.current = null;
      dropAllBut(null);
      return undefined;
    }
    wanted.current = lens;
    queue.current = queue.current.then(async () => {
      if (wanted.current !== lens || mine().some((entry) => entry.source === lens)) return;
      let result: LensLayer | null = null;
      try {
        const answer = await stage(owner, { kind, lens });
        if (answer.status === "unplaceable") result = { status: "unplaceable", layerId: null };
      } catch (error) {
        result = { status: "failed", layerId: null, reason: error instanceof Error ? error.message : String(error) };
      }
      // Asked for another meanwhile, or gone: `wanted` says what may stay.
      if (wanted.current !== lens) return dropAllBut(wanted.current);
      setProblem(result && { lens, result });
      dropAllBut(lens);
    });
    return () => {
      wanted.current = null;
    };
  }, [owner, kind, lens, saved, stage, stagedApi]);

  useEffect(() => () => stagedApi.getState().discardOwner(owner), [owner, stagedApi]);

  if (!lens) return LOADING;
  const layerId = saved ?? staged;
  if (layerId) return { status: "drawn", layerId };
  return problem?.lens === lens ? problem.result : LOADING;
};

/**
 * Hold a layer's visibility and opacity at what the caller says, for the
 * session: nothing is written to the server, and a layer that was saved gets
 * its own back. Undefined leaves the one it has.
 */
export const useHeldLayer = (layerId: string | null, held: { visible?: boolean; opacity?: number }): void => {
  const api = useSceneStoreApi();
  const { visible, opacity } = held;
  useHeldField(layerId, "visible", visible, api);
  useHeldField(layerId, "opacity", opacity, api);
};

type Held = { visible: boolean; opacity: number };
type SceneApi = ReturnType<typeof useSceneStoreApi>;

const readField = <K extends keyof Held>(state: ReturnType<SceneApi["getState"]>, id: string, field: K): Held[K] | null | undefined => {
  const layer = state.layers.find((entry) => entry.id === id) ?? state.sceneLayers.find((entry) => entry.id === id);
  return layer ? ((layer as Partial<Held>)[field] ?? null) : undefined;
};

const writeField = (api: SceneApi, id: string, patch: { visible?: boolean | null; opacity?: number | null }) => {
  const state = api.getState();
  const image = state.layers.find((layer) => layer.id === id);
  if (image) state.updateLayer({ ...image, ...patch } as typeof image);
  else state.patchSceneLayer(id, patch as Parameters<typeof state.patchSceneLayer>[1]);
};

const useHeldField = <K extends keyof Held>(layerId: string | null, field: K, value: Held[K] | undefined, api: SceneApi) => {
  // Undefined until the scene has folded the layer in; read again after a fold resets it.
  const current = useSceneStore((state) => (layerId ? readField(state, layerId, field) : undefined));
  const original = useRef<{ layerId: string; value: Held[K] | null } | null>(null);

  useEffect(() => {
    if (!layerId || value === undefined || current === undefined || current === value) return;
    if (original.current?.layerId !== layerId) original.current = { layerId, value: current };
    writeField(api, layerId, { [field]: value });
  }, [api, layerId, field, value, current]);

  useEffect(
    () => () => {
      const before = original.current;
      original.current = null;
      if (before && readField(api.getState(), before.layerId, field) !== undefined) {
        writeField(api, before.layerId, { [field]: before.value });
      }
    },
    [api, layerId, field],
  );
};

/** The objects of a layer, linked to a value held elsewhere. */
export type LayerObjects = { value: number | null; onChange: (value: number | null) => void };

/**
 * Link the objects of a layer to a value: the object it names is drawn picked
 * out, and a click on another writes that one's id, a second click null. A
 * surface through the scene's own mesh selection, a mask through the probe.
 *
 * Clicks need the probe, which reads one layer: the scene is put in PROBE from
 * NAVIGATE, and a mask pinned as what it reads.
 */
export const useLayerObjects = (layerId: string | null, objects: LayerObjects | null): void => {
  const modeApi = useModeStoreApi();
  const kind = useSceneStore((state) => {
    if (!layerId) return null;
    if (state.layers.some((layer) => layer.id === layerId && layer.labelRender)) return "mask" as const;
    return state.sceneLayers.some((layer) => layer.id === layerId && layer.__typename === "MeshLayer") ? ("mesh" as const) : null;
  });
  const linked = !!objects && kind !== null;

  useEffect(() => {
    if (!linked) return undefined;
    const probe = () => {
      if (modeApi.getState().interactionMode !== "NAVIGATE") return false;
      modeApi.getState().setInteractionMode("PROBE");
      return true;
    };
    // Linked while a shape is being drawn: once that is put away.
    if (probe() || modeApi.getState().interactionMode !== "ANNOTATE") return undefined;
    const unsubscribe = modeApi.subscribe(() => {
      if (probe()) unsubscribe();
    });
    return unsubscribe;
  }, [linked, modeApi]);

  useMaskObjects(kind === "mask" ? layerId : null, objects);
  useMeshObjects(kind === "mesh" ? layerId : null, objects);
};

const useMaskObjects = (layerId: string | null, objects: LayerObjects | null) => {
  const viewerApi = useViewerStoreApi();
  const modeApi = useModeStoreApi();
  const ledger = usePressLedger();
  const linked = !!layerId && !!objects;
  const value = objects?.value ?? null;
  const current = useRef(objects);
  useEffect(() => {
    current.current = objects;
  });

  useEffect(() => {
    if (!linked || !layerId) return undefined;
    viewerApi.getState().setProbeLayerId(layerId);
    const stopHearing = followClicks({
      viewerStore: viewerApi,
      modeStore: modeApi,
      ledger,
      onClick: (probe) => {
        const read = probe.values[0]?.value;
        if (probe.layerId !== layerId || read == null) return;
        const id = Number(read) || null;
        const linkedTo = current.current;
        linkedTo?.onChange(id === (linkedTo.value ?? null) ? null : id);
      },
    });
    return () => {
      stopHearing();
      const state = viewerApi.getState();
      if (state.probeLayerId === layerId) state.setProbeLayerId(null);
      if (state.labelSelection?.layerId === layerId) state.setLabelSelection(null);
    };
  }, [linked, layerId, viewerApi, modeApi, ledger]);

  useEffect(() => {
    if (linked && layerId) viewerApi.getState().setLabelSelection(value === null ? null : { layerId, objectId: value });
  }, [linked, layerId, value, viewerApi]);
};

const useMeshObjects = (layerId: string | null, objects: LayerObjects | null) => {
  const viewerApi = useViewerStoreApi();
  const manager = useMeshStore((state) => (layerId ? state.meshSystems[layerId] : undefined));
  const linked = !!layerId && !!objects;
  const value = objects?.value ?? null;
  const current = useRef(objects);
  useEffect(() => {
    current.current = objects;
  });
  // Our own writes are not the viewer's.
  const writing = useRef(false);

  useEffect(() => {
    if (!linked || !layerId) return undefined;
    return viewerApi.subscribe((state, previous) => {
      const selection = state.meshSelection;
      if (writing.current || selection === previous.meshSelection) return;
      const held = current.current?.value ?? null;
      if (selection?.layerId === layerId) {
        // Null while the click's object is still looked up.
        if (selection.objectId !== null && selection.objectId !== held) current.current?.onChange(selection.objectId);
      } else if (previous.meshSelection?.layerId === layerId && held !== null) {
        current.current?.onChange(null);
      }
    });
  }, [linked, layerId, viewerApi]);

  useEffect(() => {
    if (!linked || !layerId || !manager) return undefined;
    const select = (selection: Parameters<ReturnType<typeof viewerApi.getState>["setMeshSelection"]>[0]) => {
      writing.current = true;
      try {
        viewerApi.getState().setMeshSelection(selection);
      } finally {
        writing.current = false;
      }
    };
    const shown = viewerApi.getState().meshSelection;
    const mine = shown?.layerId === layerId ? shown : null;
    if (value === null) {
      if (mine) select(null);
      return undefined;
    }
    if (mine?.objectId === value) return undefined;
    let cancelled = false;
    manager
      .listObjects()
      .then((entries) => {
        if (cancelled) return;
        const entry = entries.find((candidate) => candidate.objectId === value);
        if (entry) {
          select({
            layerId,
            ordinal: entry.ordinal,
            objectId: entry.objectId,
            stats: { vertices: entry.vertexCount, indices: entry.indexCount },
            isolate: false,
          });
        } else if (viewerApi.getState().meshSelection?.layerId === layerId) select(null);
      })
      .catch((reason: unknown) => console.warn("[scene host] cannot find the object in its collection:", reason));
    return () => {
      cancelled = true;
    };
  }, [linked, layerId, manager, value, viewerApi]);
};
