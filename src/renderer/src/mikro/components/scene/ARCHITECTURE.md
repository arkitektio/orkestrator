# The scene renderer — module map

417 files, ~82k LOC. This file is the map: what lives where, what may import
what, and the invariants a refactor must not break. Read it before adding a
file, and before moving one.

## Three tiers

**`shell/` knows every feature; `features/` know `platform/`; `platform/` knows
nothing about any feature.**

```
scene/
  Scene.tsx      the public API — what a host RENDERS (provider, viewport,
                 panels, the `inCanvas` slot)
  sceneHost.ts   the HOST API — what a workflow composed over the scene may DO
                 and KNOW: layer list + placement, placement preview, world
                 picks, modes. Plain data out, no stores or fragments.
  shell/         composition root: provider, viewport, mode subtrees, chrome,
                 the registries. Mounts everything; nothing imports it back.
  platform/      the generic engine. Layer model, coordinates, camera, GPU,
                 visibility, quality, stores. Has no idea what a "label" or a
                 "mesh" is.
  features/      one folder per concern, each readable end-to-end: its math,
                 its GPU code, its layer component, its panel, its store.
```

**Workflows live outside.** A task with its own lifecycle — a session, a
draft, save/cancel — is not a rendering concern and is not a `features/`
folder. It is a component OUTSIDE `scene/` that composes over these two entry
points and imports nothing else from here; the interactive registration
workspace (`mikro/components/registration`, guarded by its own
`registrationImports.test.ts`) is the model — and it is hosted on a PAGE OF ITS
OWN (`pages/SceneRegistrationPage`, `/mikro/scenes/:id/register`), opted into
from a scene through a local action; the scene page stays a viewer and mounts
none of it. What the scene gives such a host
is deliberately generic: `Scene.Viewport`'s `inCanvas` slot for its R3F
children, and `sceneHost.ts`. If a hook in `sceneHost.ts` only makes sense for
one host, it belongs in that host.

### `platform/`

| Dir | Owns | Knows nothing about |
|---|---|---|
| `model/` | the layer vocabulary: normalisation, guards, dims, data range, render graph, scene signatures | rendering, React, any feature |
| `coords/` | world transform, axis selection, level geometry, units | how anything is drawn |
| `camera/` | pose ⇄ server state, fitting, navigation, pan/orbit, tour interpolation, the R3F camera components | what is in the scene |
| `visibility/` | frustum tests, visible voxel ranges, pass/capture partitioning, the tracker | why anything is visible |
| `quality/` | the quality governor, LOD budgets, render cost, upload budget | which layer it is throttling |
| `gpu/` | the WebGPU renderer handle, capability gate, colormaps, buffer readback | scene semantics |
| `probe/` | the probe type vocabulary, hit targeting, gating, settling, world markers | the probe UI |
| `draw/` | WebGPU-native drei replacements: lines, grid, picking | what is being drawn |
| `layerui/` | the shared layer-card vocabulary every feature card builds on | any specific layer kind |
| `attributes/` | the DuckDB/Parquet column layer shared by meshes and labels | who is asking |
| `parquet/` | the level-of-detail Parquet prefix plumbing both collection formats read through: the transport contract, the S3 store, row-group byte spans, Morton cell addressing, the byte-bounded LRU | which format's blobs are inside a row |
| `input/` | keyboard target guards | which shortcut |
| `perf/` | perf monitor, cold-open timeline, rAF coalescing, commit profiler | what it is measuring |
| `sources/` | zarr store construction and array opening | rendering |
| `stores/` | the scene-scoped zustand stores | feature internals |
| `events/` | the per-scene event bus: a shape drawn, published by the drawing path | who listens to it |

### `features/`

`bricks/` is a **shared engine, not a peer feature**: it is the pyramidal octree
volume renderer, and `volume/`, `labels/` and `probe/` are its consumers. It is
the one folder other features may import.

| Feature | Owns |
|---|---|
| `bricks/` | `octree/` planning + addressing, `gpu/` atlas/page-table/materials/repack, `residency/` the streaming state machine, `layers/` the brick layer components, `shaderspec/` CPU mirrors of the TSL shaders |
| `volume/` | intensity image layers, the two-pass compositor shell, levels + phasor editors, the render-graph editor |

| `labels/` | label-mask layers, label materials and uniforms, the object-id colour LUT, the label card |
| `annotations/` | ROI geometry, drawing gestures, the drawers and handles, annotation layers and panels, the ROI stores, and `enhancers/` (vector trace, brush skeleton, and the extraction engines the mesh designer builds on) |
| `meshes/` | the fabriks Parquet mesh-collection renderer end-to-end |
| `network/` | the konnektion Parquet network-collection renderer end-to-end — node/edge graphs (traced arbors, vessel trees, connectomes) |
| `probe/` | the probe trackers, readout settler, axis guides, and the readout UI |
| `animation/` | the camera-tour editor and player |
| `debug/` | the debug panel chrome and the `DebugSection` contract (features contribute sections via `shell/debugRegistry.ts`) |

**An annotation has one overlay, `annotations/hover/AnnotationHoverCard`**: a
button on the hovered shape that unfolds (resting on it) or pins (clicking it)
into a card, opened pinned by a click on the shape or a draw. Under what is
known about the shape (`AnnotationInfoCard`) it lists
(`AnnotationPairActions`) the rekuest actions whose two leading ports are
`(Annotation, ArrayLens)`, in that order (Run and Shortcuts allow further arguments, as on every drop). The shape goes out with the descriptors the server answers for
it (`GetAnnotationDescriptors`, per clicked shape, never on `SceneAnnotation`),
the lens is the data layer's (`effectiveDataLayerId`, picked in the control
bar's `LayerTargetPicker`) with its own.
The lens is sent as `@mikro/arraylens`, as everywhere: mikro hosts one
structure per lens kind and rekuest matches a port's identifier exactly.
The pairing is `annotationActionTarget.ts`; the full menu of a shape (no
partner) stays on right-click and the card header's ellipsis.

Below the pair, "On the crop" lists the actions that take **the crop of that
lens to the shape** (`f(ArrayLens, ...)`), before the crop exists. The menu's
subject is a stand-in array lens (`cropLensObject`, id `cut:<lens>:<shape>`,
never a lens id) carrying the descriptors mikro says the crop would have
(`Annotation.descriptorsUnder(lens:)`, the same cut `createLens(lens:,
annotation:)` makes; null when the shape misses the lens). The card asks it
with the shape's own descriptors in one query (`GetAnnotationActionDescriptors`),
and a draw asks the same in the request that makes the shape
(`CreateSceneAnnotation`, written into that query by `primeCardDescriptors`),
so the card that opens on a new shape asks nothing. Filtering needs nothing more. The crop is made only when an action runs: the menu passes
`materialize` (`SmartContextProps`), which every rekuest run path awaits
before it builds arguments, and the card answers it with one `EnsureArrayLens`
per lens and shape.

**What a run in the scene returns lands in it.** The viewport and the scene's
sidebar tabs (never the page around them: `Scene.Provider` may wrap a whole
ModelPage) mount a result sink (`features/results/SceneResultSink`, over core's
`SmartResultSink`): a rekuest row in any menu inside them hands the structures
its task returned to the sink on completion, and every array lens among them
is added as a layer with the Add Layer engine's own pick
(`forms/addLayer/stageLens.ts`: fresh picker answers, `suggestLensKinds`'
first kind, the form's request from `lensLayer.ts`). A lens the scene already
draws (itself, or one channel of it), or one its world cannot place, is said
and not added.

### The registries

Feature-vertical layouts normally collapse where shared UI has to render
per-kind pieces. `shell/` owns the dispatch tables, and **each feature
contributes one entry to each**:

```
shell/layerRegistry.ts            __typename -> { Layer2D, Layer3D }   exists
shell/layerPanel/cardRegistry.ts  __typename -> LayerCard              exists
shell/debugRegistry.ts            feature    -> DebugSection           exists
```

`cardRegistry.ts` landed when the schema split `ImageLayer` into the
fixed-shape kinds and the panel's five hard-coded, pre-partitioned card arrays
had to become nine. Its entries carry a `source` (`"layerState"` for the
lens-backed kinds, which MUST edit the objects the renderer reads, vs
`"fragment"` for the table- and collection-backed ones) and a `rank` (the
block order the panel groups by). The panel owns ordering and chrome and knows
nothing about which card is which.

`debugRegistry.ts` retired the last big sideways cluster: `DebugPanel` used to
reach into brick and mesh internals (and the annotation skeleton self-test) to
report on them. Each feature now owns its section in its own folder
(`bricks/BrickDebugSection.tsx`, `meshes/MeshDebugSection.tsx`,
`annotations/AnnotationsDebugSection.ts`) and fills the slots it has —
`Warnings`, `budgets`, `Controls`, `Body`, and a `useContribution` hook for
self-tests and copied-report keys. The contract lives in
`features/debug/debugSection.ts`; features match it STRUCTURALLY (they may not
import `features/debug`), and the registry's `Record<DebugFeature, DebugSection>`
is where a drifted entry fails to compile. `SceneViewport` hands the ordered
`DEBUG_SECTIONS` to the panel, which imports no feature.

**Adding a LENS-backed layer type has a third, and it is the one that fails
silently:** `platform/model/layerGuards.ts`'s `isBrickLayer`. The two registries
are exhaustive `Record`s, so a missing typename is a compile error; a guard is
just a boolean, and a lens layer missing from it opens no zarr store and renders
NOTHING with no error anywhere. That file now states the invariant as a type
(`MissingFromBrickLayers`) so the compiler catches it too — keep that assertion.

Adding a layer type is otherwise: one folder under `features/`, two registry
lines. A COLLECTION-backed type (fabriks, konnektion) adds two more that also
fail silently rather than loudly:

- `platform/stores/sceneStore.ts`'s `carryRawSession` — every session-local
  field must be listed there, or it silently resets on each scene re-emission.
  The type is an intersection, so an unlisted field is merely absent.
- `mikro/lib/zarr/access.ts`'s `AccessKind` — the datalayer kinds issue
  SEPARATE credentials, and a konnektion prefix cannot be read with a fabriks
  grant. A missing kind downloads nothing.
`features/annotations/enhancers/registry.tsx` already follows the same shape.

### The quad view (`shell/quad`)

Four linked panels, as in Neuroglancer: XY, XZ and YZ cross-sections and the
3D view. It is a LAYOUT of scopes, not a third display mode. `DisplayMode`
stays `"2D" | "3D"`: a third value would silently take the 3D branch in the
brick spec, the camera rig and the camera state.

- The host opts in (`Scene.Viewport layouts`: the scene page and the dataset
  workspace). The choice lives in `platform/stores/sceneLayout.ts`, outside
  the scope like `sceneViewAxes.ts`, and it is seeded from
  `PreferredView.QUAD`.
- The page's own scope is the 3D panel. `QuadSceneFrame` keeps it in the same
  keyed cell whether the quad is up or not, so toggling never remounts its
  canvas.
- Each slice is a `SceneProvider` with `viewAxes` (a `VIEW_PLANES` entry),
  `displayMode="2D"` and a `gpuBudgetShare`. It is drawn by
  `SceneViewportBody variant="panel"`: no HUD, no toolbars, no menus, no
  window-level key handlers, no snapshot and no server writes.
- What crosses scopes goes through `quadLink.ts`, a store plus a context
  carrying the 3D scope's stores (the slice providers shadow the page's
  contexts):
  - one cursor, in world spatial order;
  - the shared cross-section zoom;
  - one way only, 3D → slices: layer looks (`layerMirror.ts`, never axes or
    affine, which derive from each panel's view), non-spatial dims, probe
    targets, the interaction mode (Navigate, Probe, or Design while it shapes
    a mask) and the held keys (Space's hand, the mask tool).
- One store is SHARED rather than mirrored: the mask designer's. A slice
  panel is given the page scope's (`QuadSlicePanel`), so the three planes
  paint one session (`features/maskDesign/README.md`, "In the quad"). The 3D
  scope says the panels are there with `modeStore.flatPanels`, so a plane
  tool starts without switching it to 2D (which would leave the quad).
- The sidebar binds to the 3D scope, so a slice panel shows its own probe
  readings in the panel.
- The page viewport's bottom bar (mode switch, annotate palette, design tool
  bars) is portalled over the whole frame while the quad is up
  (`SceneHudSlotContext`, `SceneBottomBar`): it acts on all four panels.
- The panel under the pointer (`link.hovered`) takes the slice keys — Page
  Down / Up and . / , (Shift: ten slices) — and Shift + wheel; the page's own
  slice keys belong to the 3D scope, which has no slice.
- The cursor can be hidden (`link.crosshair`, the toggle on the 3D panel's
  label) and hides itself in a slice panel while a tool is held.

## Import rules

1. `platform/**` imports nothing from `features/**` or `shell/**`. No exceptions.
2. `features/<a>/**` imports nothing from `features/<b>/**`, except:
   `volume -> bricks`, `labels -> bricks`, `probe -> bricks`,
   `annotations -> bricks`.
3. `platform/model/**` and `platform/coords/**` are leaves within `scene/`.
4. `shell/**` is imported by nothing except `Scene.tsx`.

**Keep the allowlist closed.** When a new cross-edge appears the answer is to
invert it, or to demote the shared symbol to `platform/` — not to widen rule 2.
Adding an entry needs a justification line here. The absence of any such check
is precisely what turned the old `core/` into a 153-file grab-bag.

**Known sideways edges, with their reasons:**

- `meshDesign -> annotations`, `meshDesign -> meshes`: the mesh designer
  (`features/meshDesign`) is a COMPOSITION of the annotation brush (its
  gesture capture, extraction engines and param rows) and the fabriks
  reader/writer. These are the composition itself; they go away only if the
  brush and the fabriks writer move down to `platform/`, which they should
  not — both are features. The brush's types and engine functions reach the
  designer through ONE file, `meshDesign/brush.ts`, so the seam is a list
  that can be read; only the React pieces (`ParamRow`,
  `SurfaceQualityControls`, `useBrushSkeleton`) and the cubes case table the
  field's own march reads (`field/march.ts`) are imported where they are used.
- `annotations -> meshDesign` (the brush hook dispatches a DESIGN release to
  `meshDesign/tools/registry`) and
  `meshes -> meshDesign` (the Meshes panel's "edit in design" entry): the
  hand-over seams. ANNOTATE no longer hands surfaces over — a brush stroke
  there saves a path, and meshes are only ever built in DESIGN.

`architecture.test.ts` asserts the three hard-zero rules in `pnpm test`;
sideways edges between features are kept to the list above by review.

`node scripts/scene-graph.mjs` prints the same graph for a human, with
`--edges` to list every offending import.

## Invariants a restructure must not break

- **P17 — the two-plane rule.** The scene has a *render plane* (vanilla
  `store.subscribe` + imperative mutation + `invalidate()`) and a *UI plane*
  (React). React-subscribed store fields may only change at UI cadence;
  subscribe to scalars, never objects. Several components are shaped the way
  they are *because* of this and say so in their docblocks. **Never convert a
  `useFrame` / `getState()` read into a `useStore(selector)` while moving code.**
- **P33 — a change to what is drawn asks for its own frame.** The canvas is
  `frameloop="demand"`, so an unasked-for change is not drawn. Every change has
  exactly one route, and that route makes the request; nobody adds a stray
  `invalidate()` to make something appear:

  | Change comes from | Route | Who asks for the frame |
  |---|---|---|
  | Tree or props | React commit | R3F (removals too, since 9.8.2) |
  | React state, written in place | `useDrawEffect` | the hook |
  | Store subscription | `bindField` etc. (P17) | the binder's `apply` |
  | Manager | `onInvalidate` | the manager |

  A handler prop that happens to be a fresh closure also makes R3F draw, and
  that is what hid this: with the handlers `undefined` (P20) the same write drew
  nothing. Asserted by `storeSelectors.test.ts` (no raw `useLayoutEffect`) and
  `core/data/scene/stores/demandFrames.test.tsx` (R3F's half).
- **P20** — handler *attachment* is the raycast gate. Pass `undefined`, never a
  no-op handler.
- **P13** — three.js overlay geometries need an explicit `dispose()` in effect
  cleanup.
- **Code splitting is UNPROVEN here, not impossible.** This rule used to read
  "no `React.lazy` — Electron `file://` chunk loads fail", and that premise is
  gone: since `098f661e` (2026-07-11) the packaged renderer is served over the
  privileged `app://` scheme for cross-origin isolation
  (`src/main/index.ts` registers it `standard`/`secure`/`corsEnabled`;
  `WindowManager.ts` loads `${APP_ORIGIN}/index.html`), and the build already
  emits and loads dynamic chunks (`zstd`, `blosc`, `lz4`,
  `meshopt_simplifier`). What is still true is that **nobody has proven a lazy
  route in a PACKAGED build** — so anyone introducing one must verify it there,
  not in `pnpm dev`, which is served over http and proves nothing about
  `app://`. Today the renderer is a single ~22 MB chunk (~4 MB gzipped) parsed
  in full at startup; the obvious candidates if this is ever picked up are
  Monaco (reached only by `kraph/components/cypher/`), the 3D scene stack, and
  the per-service route trees.
- **The typecheck ratchet stays at 0.** Syntax errors mask everything
  downstream, so check touched files individually during a mass rewrite.
- **`COORDINATE_SYSTEMS.md` §0 is settled** — corner-anchored frames, half-voxel
  convention, no client-injected flips. Do not re-litigate.
- **Pitfall numbers P1–P34 are cross-referenced between documents.** Keep the
  numbering when splitting docs.

### Four sibling pairs that must stay siblings

These resolve at *bundle* time via `import.meta.url`, and two name a `.js` file
that does not exist on disk — neither typecheck nor a `.ts` grep will catch a
break:

| File | Reference | Sibling |
|---|---|---|
| `features/bricks/octree/repackDispatcher.ts` | `new URL("./repack-worker.js", …)` | `repack-worker.ts` |
| `features/meshes/fabriks/fabriksDecodeDispatcher.ts` | `new URL("./fabriksDecode-worker.js", …)` | `fabriksDecode-worker.ts` |
| `features/meshes/fabriks/fabriksCore.test.ts` | `dirname(fileURLToPath(import.meta.url))` | `__fixtures__/` |
| `features/network/konnektion/konnektionCore.test.ts` | `dirname(fileURLToPath(import.meta.url))` | `__fixtures__/` (committed bytes + `generate.py`) |

## Open items

- **The scene is not multi-instance-safe.** `platform/perf/perfMonitor.ts` and
  `coldOpenTimeline.ts` are module-level singletons imported by 20+ files,
  despite the per-scene scoped stores. Known and deferred.
- **`platform/stores/viewerStore.ts` is composed from slices.** Six platform
  slices live in `platform/stores/viewer/`; the bricks and meshes features own
  theirs and `SceneProvider` registers them. It is one store and one `set` —
  slices compose, they do not split, so every write stays as atomic as it was.
  Read a feature's members through its own hook (`useBrickStore`,
  `useMeshStore`), not `useViewerStore`: the hook name is what tells the next
  reader which module owns the field.

  `shell/viewerStoreComposition.test.ts` pins the composed key set, because an
  unregistered slice is the one failure a type-checker cannot see.
