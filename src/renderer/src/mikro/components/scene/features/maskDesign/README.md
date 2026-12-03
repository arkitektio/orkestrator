# The mask designer (`features/maskDesign`)

The mesh designer's sibling for **instance masks**: start a new mask on an
image, or open an existing one, edit it on the current plane, and commit a
**new** ArrayDataset (never an edit in place). The session holds only the
chunks it touched; the commit bakes and uploads everything client-side.

Status (2026-12-03): create and edit mode work end to end in code — "New
mask" on an image row, "Edit mask" on a label row, the 2D tools with their
previews and the wand, the draft, the staging card and the commit dialog —
tested in units and compiled, **not yet tried in the running app**. Objects
merge (J) and delete (Del) across the whole mask
(plan: `~/.claude/plans/mighty-wishing-dijkstra-of-79d6fd82-82ec-4a35-9596-40e97ac10174.md`).

## Using it

- The image row's dashed-square button opens a session on that image's grid
  and hands DESIGN to it in the 2D view (`modeStore.designTarget = "mask"`;
  the mesh designer's toolbar, keys and card step aside meanwhile).
- Tools act while their key is held, as in the mesh designer: **B** paint,
  **E** erase, **G** fill, **W** wand, **L** lasso, **I** pick, **J** join
  (click an object to merge it into the active one).
- **Del** (fn ⌫ on a Mac; never ⌫, which deletes selected annotations), the
  toolbar's bin or a row's bin in the staging card deletes an object.
  Merging and deleting act on the WHOLE mask, chunks never loaded included:
  they are the session's id map (`MaskEditor.merge` / `remove`), applied
  wherever the mask is read — draft, tools, counts, bake — and never written
  into chunks. Each is one undo step holding the map before and after.
- Wherever the pointer rests, the selected tool previews exactly what it
  would change (`tools/preview.ts`, the same geometry the tool runs): the
  brush's footprint in the new colour (erase in red), with the voxels it would
  spare shown faintly, inside a light-and-dark ring; the region a fill or the
  wand would take; the object a pick would choose; the area a lasso closes.
- The wand grows a region over the IMAGE from the click (`tools/wand.ts`), in
  the path enhancers' terms: Similar / Brighter / Darker than the clicked
  voxel within a tolerance, plus an Edges weight that stops it at gradients,
  with Smooth passes and hole filling. It reads one window of the image
  (`session/wandImage.ts`, ±384 cells around the click) at the coarsest level
  still no coarser than a screen pixel, through the shared worker reader, and
  writes coarse cells as blocks. **N** starts a new
  object, **[ ]** size the brush, ⌘Z / ⇧⌘Z undo and redo. *Protect* keeps
  paint off other objects and erase on the active one.
- The staging card in the layer panel lists the objects, sets the draft's
  opacity, discards, and opens the commit dialog (`commitmaskdesign`).

## Editing a mask

- A label row's ruler button opens an edit session on that mask's own grid
  (`ui/NewMaskButton.tsx`). The image under it — an image layer on the same
  grid with the same placement — is what the wand reads and what the commit
  derives from; without one the wand is off and the mask derives from the
  mask alone.
- **The base loads where the view is** (`session/baseMask.ts`): the chunks of
  the plane on screen and a margin, nearest the centre first, each read at
  exact fidelity (a label's ids must not go through float32) and laid into
  the session's uint32 chunk layout, whatever the stored dtype, codecs or
  sharding. Up to 512 MB stays loaded; past 256 MB in one view the session
  asks to zoom in.
- **Nothing is written where the base has not loaded.** The editor tells
  loaded, known-empty and not-loaded chunks apart (`MaskEditor.chunk`); a
  write into a chunk that has not loaded is refused and counted (it would
  otherwise start from zeros and erase that chunk's objects at commit), a read
  there answers `UNLOADED_ID`, which no tool takes for background. Each tool
  asks for the chunks it reaches first (`missing`) and says "still loading"
  instead of acting.
- **The layer being edited is hidden** while the session is open
  (`ui/MaskSessionHost.tsx`); the draft draws the base's loaded chunks itself,
  edits included, so an erased object looks erased. Discard shows it again;
  after a commit it stays hidden, the new mask's layer in its place. Colour-by
  and filters of that layer do not show while editing.
- **New objects take provisional ids** (from 2²³, shown as "new 1", "new 2"):
  the base's highest id is known only once the commit has read all of it.
  Picking a base object to paint with does not move them.
- **The commit reads the whole base again** and writes a NEW dataset: every
  chunk of the grid is visited, the session's copy where it has one, and
  passed on to the upload as it is read; the touched chunks go last, their
  provisional ids renumbered after the base's highest
  (`commit/bakeMask.ts`). The base's layout does not carry over: the new mask
  is always this designer's uint32 + gzip zarr. A base that already uses ids
  in the provisional range cannot take new objects (the commit says so).
- The new dataset derives from the image (IDENTITY, CATEGORIZED) and then
  from the edited mask (lineage only, no transform); with no image, from the
  mask alone (IDENTITY, CATEGORIZED). Both shapes were checked against
  mikro's writer in a rolled-back transaction.
- Uploads open one grant per level when that level's first chunk is ready
  and renew it before it lapses (`refreshZarrUpload`): reading a large base
  can outlast the grant's hour.

## What a committed mask is

- `uint32` ids, `0` = background, one **zarr v3 array per pyramid level**,
  each its own datalayer store (`createArrayDataset` `data` + `scales[].array`).
- **Sparse.** `fill_value: 0`; a chunk that is all background is never
  uploaded, and reads as fill (our reader turns a 404 into a fill chunk;
  `finishZarrUpload` reads only `zarr.json`).
- The image's level-0 grid minus its channel (`grid/maskGrid.ts`): same shape
  on the axes they share, chunks from the image's spatial chunking, levels
  following the image's pyramid factors as integer MODE reductions.
- Registered `derivedFrom` the image: DATASET, BY_DIMENSION IDENTITY over the
  shared axes, `CATEGORIZED` (`commit/maskDatasetInput.ts`), every level
  `scaleMethod: MODE` with its `scale` / `translation`, and a
  `segmentation: INSTANCE` anchor. Checked against mikro's input models and
  label-pyramid guard in the container.
- Codecs `bytes` + `gzip`: the browser encodes gzip natively
  (`CompressionStream`), zarrita decodes it natively. Round-tripped through
  zarrita and through the scene's own codec pipeline in the tests.

## Submodules

| dir | owns |
|-----|------|
| `grid/` | chunk addressing (`chunks.ts`), the mask grid from an image (`maskGrid.ts`), MODE reduction and stale-parent propagation (`modeDownsample.ts`) — pure |
| `store/` | the copy-on-write chunk delta with run-length undo records (`chunkDelta.ts`), id rules: display ceiling 2²⁴, provisional ids, remaps (`ids.ts`) |
| `zarr/` | `zarr.json` and chunk encoding (`maskZarr.ts`) |
| `commit/` | bake, streamed (`bakeMask.ts`) → upload per level, grant renewed (`uploadZarr.ts`) → register + label layer (`commitMask.ts`) |
| `session/` | the session's voxels, counts and undo (`maskEditor.ts`); the grid from an image layer and world point → plane voxel (`planeMapping.ts`); the wand's image window (`wandImage.ts`); the base mask as it loads (`baseMask.ts`); the view's rectangle on the plane (`viewRect.ts`) |
| `tools/` | the key registry (`registry.ts`), the plane geometry — capsule, polygon, flood (`raster.ts`) — what each tool writes (`apply.ts`), the wand's metric (`wand.ts`) and every tool's preview (`preview.ts`) |
| `render/` | ids → the label material's colours, on the CPU (`draftColors.ts`); the preview quad (`previewSurface.ts`); draw order (`renderOrder.ts`) |
| `ui/` | the 2D capture + draft tiles (`MaskDesignSession`), toolbar, staging card, commit dialog, the row's "New mask" button |

The draft is one RGBA quad per touched chunk on the current plane, coloured
on the CPU with the label shader's hash (seed 0, the default palette's S/V),
so it looks like the label layer the commit adds. The point under the
pointer comes from the layer's own affine: its lattice is the dataset's
level-0 grid (a lens' spatial slices clip, they do not shift), so the
inverse affine gives mask voxels directly.

## Open

- The zarr upload grant's `region` (needed to sign the PUTs) came with
  arkitekt-datalayer 3.2.0; mikro needs that version or newer.
- The feature imports only `platform/`: the flat capture helpers moved to
  `platform/input/flatCapture.ts` (re-exported by `annotations/drawGesture.ts`),
  and the hue hash comes from `platform/gpu/instanceColormaps.ts`.
- Hover previews stay cheap: a fill preview floods at most 2¹⁸ voxels (past
  that it says "large or open region" instead), the heavy previews run at
  most every 50 ms and back off to 200 ms after one that took longer than a
  frame. The lasso's live fill is a triangulated shape, while the tool fills
  even-odd: a self-crossing lasso may preview differently from what it fills.
- Fill is capped at 2²¹ voxels and reaches at most 1024 voxels from the click
  (its visited map is that window, not the plane): a region past either is
  "open", and the fill is taken back with a reason.
- The draft is drawn in 128² tiles (`DRAFT_TILE`), versioned per tile, so a
  stroke re-uploads only what it touched, whatever the zarr chunk size.
- The slice painted on is the brick planner's (`planeOnSlice`): the lattice z
  of `(0, 0, currentZ)`, floored; past the stack nothing paints, as nothing
  is drawn.
- The zarr reader no longer warns about missing chunks of an integer array
  whose fill is 0 (`get-worker.ts`): that is how a sparse mask looks.
- The brush radius is in image voxels, not screen pixels.
- Edit mode: every chunk of the base is downloaded and re-encoded into the
  new prefix — a full transfer per edit commit.
- The draft is coloured with seed 0, as a new label layer is; an edited
  mask whose layer used another seed changes colour while editing.
