import { createStore } from "zustand/vanilla";
import { immer } from "zustand/middleware/immer";
import { AxisType, PreferredView, SceneFragment, SceneLayerFragment as RawSceneLayerFragment } from "@/mikro/api/graphql";
import { createScopedStoreHooks } from "@/core/util/createScopedStore";
import { sameDimExtents, type DimExtent } from "../model/dimExtents";
import { isBrickLayer, type BrickLayerFragment, type SceneLayerFragment } from "../model/layerGuards";
import { viewLayer } from "../model/viewLayer";
import { worldViewTriple, type ViewAxes } from "@/core/data/scene/coords/viewAxes";
import { reconcileSceneLayers } from "../model/layerReconcile";
import { expandRegionCopies, followParent, isPlacedPerRegion, regionParentOf } from "../model/regionCopies";
import { layerStructureKey } from "../model/sceneStructure";
import {
  applyPlacementPreview,
  prunePreviewBases,
  type PreviewPlacement,
} from "../model/placementPreview";
import {
  normalizeBrickLayer,
  type LayerState,
  type SceneTransformContext,
} from "../model/layerModel";
import { planDefaultVolumeLods } from "../quality/lodPlanning";
import { hydrateLayerEntries } from "../attributes/sparseEntry";
import type { LensLookup } from "@/mikro/lib/lenses/lensSelection";
import { composeLatticeAffine } from "@/core/data/scene/coords/transformGraph";
import { composeDeltas, remapDelta, type DisplayRemap } from "../model/displayRemap";
import type { FabriksInstanceColormap } from "../gpu/instanceColormaps";

// Re-exported for the store's many consumers (the model lives in core/).
export type { LayerState };

/**
 * Session-local render state a MESH layer carries beyond its fragment. These
 * fields have nowhere to be stored — `updateMeshLayer` accepts the layer's
 * material, its pickers and their active indices, but none of the client-side
 * render presets below — so, exactly like the card's visibility toggle, they
 * live for the session and no longer.
 */
export type MeshLayerSessionState = {
  /** Which instance colormap the collection is colored by (default "hues"). */
  instanceColormap?: FabriksInstanceColormap;
  /** Color by instance id (the DEFAULT) vs the layer's uniform materialColor.
   * Explicit rather than inferred from materialColor's presence — a layer
   * with a stored color must still be instance-colorable. */
  colorByInstance?: boolean;
  /** Per-layer LOD preset: the planner's pixel-error budget (1 / 2 / 4 px). */
  detail?: "fine" | "balanced" | "fast";
  /** Flat derivative normals (the default) vs smooth per-cell normals. */
  flatNormals?: boolean;
  /** Double-sided surfaces (the default) vs front faces only. */
  doubleSided?: boolean;
  /** 2D cross-section thickness multiplier over the scene's z-step (1/3/5). */
  slabScale?: number;
};

/**
 * Session-local render state a NETWORK layer carries beyond its fragment.
 *
 * `detail` and `slabScale` mean exactly what they mean for a mesh. The two
 * `*Override` fields exist because `showNodes` and `directed` ARE stored on the
 * layer — the override is what lets the card toggle them instantly and keep the
 * server write behind Save, so a glance at the graph never costs a round trip.
 * A null override means "use the stored value".
 */
export type NetworkLayerSessionState = {
  /** Which instance colormap the graph is colored by (default "hues"). */
  instanceColormap?: FabriksInstanceColormap;
  /** Color by instance id (the DEFAULT, the mesh layer's convention) vs the
   * layer's uniform materialColor — same field, same semantics. */
  colorByInstance?: boolean;
  /** Per-layer LOD preset: the planner's pixel-error budget. */
  detail?: "fine" | "balanced" | "fast";
  /** 2D cross-section thickness multiplier over the scene's z-step (1/3/5). */
  slabScale?: number;
  /** Session override of the stored `showNodes`. */
  showNodesOverride?: boolean;
  /** Session override of the stored `directed`. */
  directedOverride?: boolean;
};

/** Session-local state an ANNOTATION layer carries beyond its fragment. */
export type AnnotationLayerSessionState = {
  /**
   * Follow the collection's subscription, so shapes drawn, edited or deleted
   * elsewhere show up as they happen. Off by default: the list is fetched once
   * and then only our own draws and deletes change it (never polled).
   */
  liveAnnotations?: boolean;
  /**
   * Draw the shapes made from other shapes of the collection too (refinements,
   * conversions, split pieces). Off by default: a derived shape is drawn only
   * as an overlay while its source's card is open (`lib/annotations/derivedShapes`).
   */
  showDerivedAnnotations?: boolean;
};

/** A polymorphic scene layer plus its session-local render state. */
export type SceneLayer = SceneLayerFragment &
  MeshLayerSessionState &
  NetworkLayerSessionState &
  AnnotationLayerSessionState;

export interface SceneState {
  /**
   * The scene's id. Here so a composed panel can reach it from context instead
   * of having it threaded down as a prop — the store is already the scene's
   * identity everywhere else.
   */
  id: string;
  /**
   * How the scene asks to be opened. Read only by the preference control (the
   * opening view is decided once, at mount, in `Scene.tsx`) — held here so the
   * control shows what the scene ACTUALLY says rather than only what this
   * session saved, and so a save reflects without a refetch.
   */
  preferredView: PreferredView;
  setPreferredView: (view: PreferredView) => void;
  /**
   * Does the scene already have a picture (`Scene.latestSnapshot`)?
   *
   * Held here, rather than read back off the fragment, because the auto-snapshot
   * needs it from deep inside the viewport where the fragment is not threaded —
   * and because it has to flip the moment a snapshot is taken, so the one-shot
   * cannot fire twice in a session.
   */
  hasSnapshot: boolean;
  markSnapshotTaken: () => void;
  spatialUnit: string;
  /**
   * The scene's coordinate-system graph (world CS, reachable systems, edges) —
   * what non-image layers (meshes, ROIs) compose their transforms from.
   */
  transformContext: SceneTransformContext;
  /**
   * Raw polymorphic layers (all __typenames), consumed by the render dispatch.
   *
   * NOT write-once: the layer set is dynamic (the server mints an
   * `AnnotationLayer` on a scene's first annotation, layers are added and
   * deleted), and `syncSceneLayers` folds those changes in while the scene
   * keeps rendering. Untouched layers keep their object identity across a
   * fold, so a subscription that reads one layer out of this list still
   * settles — see `platform/model/layerReconcile.ts`.
   */
  sceneLayers: SceneLayer[];
  /**
   * Render copies of the layers placed per region (`regionCopies.ts`): one
   * per region, each on its own map and clipped to its box. Dispatched like
   * scene layers, never listed in the panel; their states are in `layers`.
   */
  regionLayers: SceneLayer[];
  /** Normalized BRICK-backed layers — images and label masks alike — and the region copies' states. */
  layers: LayerState[];
  updateLayer: (updatedLayer: LayerState) => void;
  /**
   * Fold a new layer set into the LIVE store, id-keyed — the alternative to
   * rebuilding the whole store scope (which unmounts the canvas and re-opens
   * every zarr array). Layers that did not structurally change keep their
   * exact objects, so session-only state and the layer-keyed caches downstream
   * survive. See `platform/model/layerReconcile.ts` for the contract.
   *
   * The world frame is deliberately NOT a parameter: it is scope-scoped (a
   * world change rebuilds the scope), so the fold composes affines against
   * this store's own `transformContext` and can never silently adopt a new
   * world.
   */
  syncSceneLayers: (
    nextLayers: readonly RawSceneLayerFragment[],
  ) => { addedLayerIds: string[]; removedLayerIds: string[] };
  /**
   * Republish `layers` with a NEW array reference and identical elements. The
   * only way to ask the trackers for a replan when nothing about the layers
   * changed but their zarr arrays did (a store that opened late).
   */
  touchImageLayers: () => void;
  /**
   * Re-derive what was waiting on a lens the session had not resolved yet: a
   * render-graph source drawn at its fallback channel (`LayerState.lensPending`)
   * and a sparse colouring that could not name its matrix. Called once a late
   * `lensRegistry.resolveMany` lands; a no-op, with no store write, when nothing
   * was waiting.
   */
  refreshLensSelections: () => void;
  /**
   * Patch one polymorphic scene layer in place.
   *
   * The image path has `updateLayer` because those layers are normalized into
   * `LayerState`; a mesh or annotation layer is consumed straight off the
   * fragment, so its view state is edited here.
   *
   * Two callers, two meanings. SESSION state (visibility, palette, detail) is
   * patched here and nowhere else — `updateLayer` the mutation is typed to
   * return `ImageLayer`, so it has no home on the server. STORED mesh state
   * (`colorBys`/`filterBys` and their active indices) goes through
   * `updateMeshLayer` and is folded back in here afterwards, because
   * `syncSceneLayers` keeps the previous raw object whenever a layer's
   * STRUCTURE key is unchanged — a re-emission that changed only a mesh
   * layer's content would otherwise be discarded.
   */
  /**
   * Per-track-layer tail length, in the track table's own time units.
   *
   * Session-local: `updateTrackLayer` carries the layer's line width, colouring
   * and compositing, but a tail window is a property of how you are LOOKING at
   * a trajectory rather than of the trajectory, and the server has no field for
   * it. Missing entry = `DEFAULT_TAIL_WINDOW`.
   */
  trackTailWindows: Record<string, number>;
  setTrackTailWindow: (layerId: string, window: number) => void;
  /**
   * The dims a layer OBSERVED in its data, published by its renderer once the
   * read lands. One half of the scrubber protocol (`DimExtent`); the other half
   * is DECLARED and never comes through here.
   *
   * The split is declared vs observed, not brick vs non-brick:
   *  - A lens-backed layer — image, label, vector field — states its extents in
   *    its fragment. `DimSliderPanel` derives those directly, so its sliders
   *    exist at first paint and survive a mode toggle or a budget cull. Routing
   *    them through a renderer effect would tie a fact that never changes to
   *    whether `LayerRenderer` chose to mount the layer.
   *  - A table-backed layer — tracks, points — has no lens. Its timeline is a
   *    fact about the PARQUET, unknowable until the scan returns, so it can only
   *    be published, and only from the renderer that read it.
   *
   * Null clears a layer's entry: on unmount, and while the layer is hidden — a
   * hidden layer must not keep a slider alive, which is what the panel's brick
   * half has always done by skipping `visible === false`.
   */
  layerDimExtents: Record<string, DimExtent[]>;
  setLayerDimExtents: (layerId: string, extents: DimExtent[] | null) => void;
  patchSceneLayer: (id: string, patch: Partial<SceneLayer>) => void;
  /**
   * The SERVER placements of the layers currently drawn with a placement
   * preview, by layer id. Empty when nothing is previewed. See
   * `platform/model/placementPreview.ts` and COORDINATE_SYSTEMS.md §1 R1a.
   */
  placementPreviewBases: Record<string, PreviewPlacement>;
  /**
   * Draw `layerIds` with `worldDelta` (row-major 4×4, world [x, y, z] slots)
   * applied on top of their server placement; null or identity clears. Layers
   * previewed before and not listed are restored. Session-only, never
   * persisted, and dropped by `syncSceneLayers` for any layer the server
   * re-places.
   *
   * Every member is written in ONE `set`: layers that merge into one brick
   * pass share an affine key (`mergeMembers.ts`), and moving them one by one
   * would split the bucket for a frame.
   */
  setPlacementPreview: (
    layerIds: readonly string[],
    worldDelta: readonly (readonly number[])[] | null,
  ) => { failures: { layerId: string; reason: string }[] };
  /**
   * What the registration host last asked `setPlacementPreview` for; null
   * when nothing is previewed. Kept so the display remap can be composed on
   * top of it (`R · D · asAffine`) without either clobbering the other.
   */
  placementPreviewRequest: {
    layerIds: readonly string[];
    worldDelta: readonly (readonly number[])[];
  } | null;
  /**
   * The display remap (`platform/model/displayRemap.ts`, COORDINATE_SYSTEMS.md
   * §1 R1b): one world axis drawn stretched for EVERY layer. Session-only; the
   * source of truth lives outside the scope (`sceneDisplayRemap.ts`) and is
   * pushed in by `DisplayRemapSync`, since a view change rebuilds this store.
   */
  displayRemap: DisplayRemap | null;
  setDisplayRemap: (remap: DisplayRemap | null) => void;
}

export const createSceneStore = ({
  scene,
  resolveLens = () => undefined,
  viewAxes,
}: {
  scene: SceneFragment;
  /**
   * What a lens named by bare id selects (`lensRegistry(client).peek`). The
   * store reads it wherever a layer enters: a render-graph source's channel and
   * a sparse colouring's position are both stated as lens ids on the wire.
   * Synchronous by contract — the provider resolves before it folds.
   */
  resolveLens?: LensLookup;
  /**
   * Which world axis each screen axis shows (`viewAxes.ts`); identity when
   * absent. A store is built for ONE view: the provider rebuilds the scope
   * when it changes, since every layer's axes and lattice are derived from it.
   */
  viewAxes?: ViewAxes | null;
}) => {
  // No `coordinateSystems` or `registrations`: edges self-describe their
  // axis order (inputAxes/outputAxes) and placement comes from each layer's
  // pathToWorld, so the fragment ships neither global list.
  const transformContext = {
    worldCoordinateSystem: scene.worldCoordinateSystem,
    viewAxes: viewAxes ?? null,
  };
  // Sparse picker entries get their matrix and position here, once, so every
  // reader downstream sees the entry shape it always read (`sparseEntry.ts`);
  // an array-lens layer gets the axes it is drawn by under the view.
  const hydrate = <L extends RawSceneLayerFragment>(layer: L) =>
    viewLayer(hydrateLayerEntries(layer, resolveLens), transformContext);
  const sceneLayers = scene.layers.map(hydrate);

  // Region copies, rebuilt after every write from the real layers. Cached on
  // the objects they derive from, so an unchanged layer keeps its copies'
  // identity (the reconcile's rule) and a settings write moves only its own.
  const rawCopies = new WeakMap<object, SceneLayer[]>();
  const copyBases = new WeakMap<object, LayerState>();
  const followed = new WeakMap<object, WeakMap<object, LayerState>>();
  const withRegionCopies = (raws: readonly SceneLayer[], states: readonly LayerState[]) => {
    const own = states.filter((state) => regionParentOf(state.id) == null);
    const byId = new Map(own.map((state) => [state.id, state]));
    const regionLayers = raws.flatMap((raw) => {
      if (!isPlacedPerRegion(raw as never)) return [];
      let copies = rawCopies.get(raw);
      if (!copies) {
        copies = expandRegionCopies([raw as never]).map((copy) =>
          viewLayer(copy as SceneLayer, transformContext),
        ) as SceneLayer[];
        rawCopies.set(raw, copies);
      }
      return copies;
    });
    const copies = regionLayers.filter(isBrickLayer).flatMap((raw) => {
      const parent = byId.get(regionParentOf(raw.id)!);
      if (!parent) return [];
      let base = copyBases.get(raw);
      if (!base) {
        base = normalizeBrickLayer(raw, parent.defaultVolumeLOD ?? null, transformContext, resolveLens);
        copyBases.set(raw, base);
      }
      let byBase = followed.get(parent);
      if (!byBase) followed.set(parent, (byBase = new WeakMap()));
      let state = byBase.get(base);
      if (!state) byBase.set(base, (state = followParent(parent, base)));
      return [state];
    });
    return { regionLayers, layers: [...own, ...copies] };
  };
  // Every LENS-backed layer — images, label masks and the three fixed-shape
  // kinds alike: all are a Lens over an array, so all plan, pool and stream
  // through the same path (see `isBrickLayer`).
  const brickLayers = sceneLayers.filter(isBrickLayer);
  const defaultVolumeLods = planDefaultVolumeLods(brickLayers);

  // Units are per-axis on the world coordinate system now (the scene-level
  // `spatialUnit` enum is gone); the scale bar shows the first spatial axis'.
  const spaceAxis = scene.worldCoordinateSystem?.axes.find((axis) => axis.type === AxisType.Space);

  return createStore<SceneState>()(
    immer((set, get) => {
    /**
     * Draw every layer with its preview delta on top of its server placement:
     * the display remap `R` on all of them, the registration delta `D` on the
     * ones the host asked for, composed `R · D` (COORDINATE_SYSTEMS.md §1
     * R1a/R1b). Always from the stored bases, so neither drifts the other,
     * and every member is written in ONE `set` (merge buckets stay whole).
     */
    const applyPreviews = (): { layerId: string; reason: string }[] => {
      const {
        sceneLayers,
        layers,
        placementPreviewBases,
        placementPreviewRequest,
        displayRemap,
        transformContext,
      } = get();
      const worldSpatial = worldViewTriple(transformContext);
      const remap = remapDelta(displayRemap, transformContext.viewAxes as ViewAxes | null);
      const asked = new Set(placementPreviewRequest?.layerIds ?? []);
      const result = applyPlacementPreview<SceneLayer, LayerState>({
        sceneLayers,
        layers,
        bases: placementPreviewBases,
        deltaOf: (layer) =>
          composeDeltas(remap, asked.has(layer.id) ? placementPreviewRequest!.worldDelta : null),
        worldSpatial,
        // Exact for lens-backed layers (the triple `composeLayerAffine`
        // reduces with). Every other kind assumes its data names its
        // spatial axes like the world does — only consulted when the delta
        // leaves the axes a PARTIAL placement constrains, where a
        // differently-named 3D collection would preview flattened.
        dataSpatialOf: (layer) =>
          isBrickLayer(layer)
            ? [layer.renderAxes.x, layer.renderAxes.y, layer.renderAxes.z]
            : worldSpatial,
        placeImage: (state, placement) => {
          const asAffine = placement as unknown as LayerState["asAffine"];
          return {
            ...state,
            asAffine,
            affineMatrix: composeLatticeAffine(transformContext, { ...state, asAffine }),
          };
        },
      });
      // The PLAIN-OBJECT form, as in `syncSceneLayers`: untouched layers
      // keep their identity, which the immer finalizer would not preserve.
      if (result.changed) {
        set({
          sceneLayers: result.sceneLayers,
          layers: result.layers,
          placementPreviewBases: result.bases,
        });
      }
      return result.failures;
    };

    return ({
      id: scene.id,
      preferredView: scene.preferredView,
      setPreferredView: (view) =>
        set((state) => {
          state.preferredView = view;
        }),
      hasSnapshot: scene.latestSnapshot != null,
      markSnapshotTaken: () =>
        set((state) => {
          state.hasSnapshot = true;
        }),
      // A pixel-grid world has NO unit on its axes (`Axis.unit` is null there
      // by contract), so everything downstream (scale bar, draw readouts)
      // shows "px" rather than claiming a physical unit that was never
      // measured.
      spatialUnit: String(spaceAxis?.unit ?? "").trim() || "px",
      transformContext,
      trackTailWindows: {},
      layerDimExtents: {},
      placementPreviewBases: {},
      placementPreviewRequest: null,
      displayRemap: null,
      setPlacementPreview: (layerIds, worldDelta) => {
        const request =
          worldDelta && layerIds.length ? { layerIds: [...layerIds], worldDelta } : null;
        set({ placementPreviewRequest: request });
        const failures = applyPreviews();
        // Only the registration host's own layers: a layer the remap alone
        // could not move is not its business.
        const asked = new Set(request?.layerIds ?? []);
        return { failures: failures.filter((failure) => asked.has(failure.layerId)) };
      },
      setDisplayRemap: (remap) => {
        set({ displayRemap: remap });
        applyPreviews();
      },
      sceneLayers,
      ...withRegionCopies(
        sceneLayers,
        brickLayers.map((layer) =>
          normalizeBrickLayer(layer, defaultVolumeLods.get(layer.id) ?? null, transformContext, resolveLens),
        ),
      ),
      // The render graph is the single rendering truth: transfer edits flow
      // graph → store (RenderGraphSection derives the flat clim/colormap
      // fields from the primary channel). No caller writes flat fields
      // directly, so no fold-back is needed here.
      updateLayer: (updatedLayer) =>
        set((state) => {
          const index = state.layers.findIndex((layer) => layer.id === updatedLayer.id);
          if (index !== -1) {
            // A label card folds the server's answer in through here, and that
            // answer names sparse entries by lens again.
            state.layers[index] = hydrateLayerEntries(updatedLayer, resolveLens);
            // Its region copies draw with its settings.
            state.layers.forEach((copy, j) => {
              if (regionParentOf(copy.id) === updatedLayer.id) {
                state.layers[j] = followParent(state.layers[index] as LayerState, copy as LayerState);
              }
            });
          }
        }),
      setTrackTailWindow: (layerId, window) =>
        set((state) => {
          state.trackTailWindows[layerId] = window;
        }),
      setLayerDimExtents: (layerId, extents) =>
        set((state) => {
          // Guard the no-op STRUCTURALLY, not by identity: this is written from
          // an effect on every geometry reload, and the publisher rebuilds the
          // array each run, so a fresh array of identical entries would replace
          // the record and re-run every selector reading it (P17).
          if (extents === null || extents.length === 0) {
            if (layerId in state.layerDimExtents) delete state.layerDimExtents[layerId];
            return;
          }
          const current = state.layerDimExtents[layerId];
          if (current && sameDimExtents(current, extents)) return;
          state.layerDimExtents[layerId] = extents;
        }),
      patchSceneLayer: (id, patch) =>
        set((state) => {
          const index = state.sceneLayers.findIndex((layer) => layer.id === id);
          if (index !== -1) {
            // `hydrate` for the same reason as in `updateLayer`: a saved mesh or
            // network layer's pickers come back naming lenses.
            Object.assign(state.sceneLayers[index], hydrateLayerEntries(patch, resolveLens));
          }
        }),
      refreshLensSelections: () => {
        const { sceneLayers: raws, layers, transformContext } = get();
        const nextRaws = raws.map(hydrate);
        const rawById = new Map(nextRaws.map((layer) => [layer.id, layer]));
        const nextLayers = layers.map((state) => {
          const raw = rawById.get(state.id);
          if (!state.lensPending || !raw || !isBrickLayer(raw)) return state;
          // The same carry a structural fold makes: it is the same layer, so
          // its LOD and its session fields come along.
          return {
            ...normalizeBrickLayer(
              raw,
              state.defaultVolumeLOD ?? null,
              transformContext,
              resolveLens,
            ),
            fixedLOD: state.fixedLOD,
            defaultVolumeLOD: state.defaultVolumeLOD,
            visible: state.visible,
          };
        });
        const rawsMoved = nextRaws.some((layer, index) => layer !== raws[index]);
        const layersMoved = nextLayers.some((layer, index) => layer !== layers[index]);
        if (!rawsMoved && !layersMoved) return;
        // The PLAIN-OBJECT form, as in `syncSceneLayers`: untouched layers keep
        // their identity, which the immer finalizer would not preserve.
        set({
          ...(rawsMoved ? { sceneLayers: nextRaws } : {}),
          ...withRegionCopies(nextRaws, nextLayers),
        });
      },
      syncSceneLayers: (nextLayers) => {
        const { sceneLayers, layers, transformContext } = get();
        const result = reconcileSceneLayers<SceneLayer, SceneLayer & BrickLayerFragment, LayerState>({
          previousSceneLayers: sceneLayers,
          previousLayers: layers.filter((state) => regionParentOf(state.id) == null),
          nextLayers: nextLayers.map(hydrate) as SceneLayer[],
          // Named `isImage` by the generic; what it MEANS is "normalize this
          // one into `layers`", which is every brick-backed layer.
          isImage: (layer): layer is SceneLayer & BrickLayerFragment => isBrickLayer(layer),
          structureKey: layerStructureKey,
          planDefaultLods: (bricks) => planDefaultVolumeLods(bricks as BrickLayerFragment[]),
          normalize: (layer, defaultVolumeLod) =>
            normalizeBrickLayer(layer, defaultVolumeLod, transformContext, resolveLens),
          // New objects, never a mutation of the stored one: after any earlier
          // `updateLayer`/`patchSceneLayer` the stored objects are immer-frozen.
          carryImageSession: (previous, next) => ({
            ...next,
            fixedLOD: previous.fixedLOD,
            defaultVolumeLOD: previous.defaultVolumeLOD,
            visible: previous.visible,
          }),
          // EVERY session field must be listed here. One that is omitted
          // silently resets on each scene re-emission, and nothing type-checks
          // it — the type is an intersection, so an unlisted field is merely
          // absent rather than wrong.
          carryRawSession: (previous, next) => ({
            ...next,
            instanceColormap: previous.instanceColormap,
            colorByInstance: previous.colorByInstance,
            detail: previous.detail,
            flatNormals: previous.flatNormals,
            doubleSided: previous.doubleSided,
            slabScale: previous.slabScale,
            showNodesOverride: previous.showNodesOverride,
            directedOverride: previous.directedOverride,
            liveAnnotations: previous.liveAnnotations,
            showDerivedAnnotations: previous.showDerivedAnnotations,
          }),
        });

        const summary = {
          addedLayerIds: result.addedLayerIds,
          removedLayerIds: result.removedLayerIds,
        };
        if (!result.sceneLayersChanged && !result.layersChanged) return summary;

        // A layer the fold re-derived (or dropped) carries the SERVER's
        // placement again, so its placement-preview base is stale: forget it.
        // Kept layers are exactly the ones whose stored object survived.
        const previousRaw = new Set<SceneLayer>(sceneLayers);
        const keptIds = new Set(
          result.sceneLayers.filter((layer) => previousRaw.has(layer)).map((layer) => layer.id),
        );
        const prunedBases = prunePreviewBases(get().placementPreviewBases, keptIds);
        // A tail window is the USER's setting, so it survives a re-derived
        // layer (unlike a preview base) and goes only with a removed one.
        const liveIds = new Set(result.sceneLayers.map((layer) => layer.id));
        const tails = get().trackTailWindows;
        const prunedTails = Object.keys(tails).some((id) => !liveIds.has(id))
          ? Object.fromEntries(Object.entries(tails).filter(([id]) => liveIds.has(id)))
          : null;
        // A re-derived layer leaves the registration request too: its new
        // placement is (typically) the saved registration, and previewing the
        // same delta on top of it would apply it twice (R1a).
        const request = get().placementPreviewRequest;
        const keptRequest = request
          ? request.layerIds.filter((id) => keptIds.has(id))
          : null;

        // The PLAIN-OBJECT form on purpose: the immer middleware only runs
        // `produce` for function updaters, so this bypasses the finalizer.
        // Going through it would freeze/clone the reused elements and break
        // the identity preservation the reconcile exists for.
        set({
          sceneLayers: result.sceneLayers,
          ...withRegionCopies(result.sceneLayers, result.layers),
          ...(prunedBases ? { placementPreviewBases: prunedBases } : {}),
          ...(prunedTails ? { trackTailWindows: prunedTails } : {}),
          ...(request && keptRequest && keptRequest.length !== request.layerIds.length
            ? {
                placementPreviewRequest: keptRequest.length
                  ? { ...request, layerIds: keptRequest }
                  : null,
              }
            : {}),
        });
        // New and re-derived layers carry the server's placement: draw them
        // remapped like the rest. (Kept layers already are; their delta is
        // recomputed from the same base, so this is idempotent.)
        if (get().displayRemap) applyPreviews();
        return summary;
      },
      touchImageLayers: () => set({ layers: [...get().layers] }),
    });
    }),
  );
};

const {
  StoreContext: SceneStoreContext,
  useScopedStore: useSceneStore,
  useStoreApi: useSceneStoreApi,
} = createScopedStoreHooks<SceneState>("SceneStore");

export { SceneStoreContext, useSceneStore, useSceneStoreApi };
