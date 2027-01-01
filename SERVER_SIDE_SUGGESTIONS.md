# Server-side suggestions

Backend fields, filters, aggregates and events the app needs and does not have.

Each entry says what to add, why (the screen that needs it), and what the app
does until then. New code must not add workarounds (no scanning, no N+1, no
client-side filtering of a paginated list, no client walk of a placement
path). It waits for the field, and the field is listed here. Remove an entry
once the field has shipped and the client uses it (regenerate with
`pnpm <service>`).

Paths are relative to `src/renderer/src/`.

---

## mikro

### How a tissue shows in CT, on its kind (from 2026-12-28)

`CoordinateAnchor.contrast` and `meaning` (ATTENUATION, HU) say what a CT's
values are, but no kind says where it lies on that scale, so a CT layer's card
(`ContrastCard.tsx`) lists five textbook values kept in the client
(`lib/contrast/hounsfield.ts`): air, fat, water, soft tissue, bone. Ask:

- **a behaviour `ATTENUATES`** on `EntityKind`, with `hounsfield: { min, max }`
  (at the tube voltage it was given for, if known), as FLUORESCES has its
  peaks: for structures (bone, liver, grey matter) and for reagents (iodine);
- which of these kinds a dataset's body region may hold, so the card lists the
  tissues of a head or a chest instead of the same five.

Until then the list is the same for every CT.

### A CT's or MR's window when a scene is made (from 2026-12-28)

A layer with neither `climMin` nor `climMax` is windowed in the client
(`lib/contrast/windows.ts`): Hounsfield units as soft tissue (level 40, width
400), any other CT or MR image from its 1st to its 99th percentile. One the
server made with limits keeps them, so where a default scene is given the whole
range, the scan still opens flat. Ask: leave both null, or give those, when the
default display names none and the anchor's `contrast` or `meaning` says so
(DICOM's own Window Center and Width first, where the file has them).

### The derivation key in the walk for a collaboration (from 2026-12-18)

- **`DescendantNode.derivationKey: DerivationKey`**, as `LineageNode`,
  `LineageRef` and `MeasuredNode` have it: the picker of what goes into a
  collaboration (`forms/collaboration/DerivedLineageGraph.tsx`, `descendants`)
  should title a derived output by its key ("mask"), as the lineage canvas does.

Until then it shows names.

### Pictures of charts (from 2026-12-17)

A lineage tile shows the picture of the scene its data opens in
(`LineageNode.snapshot`). A table has none: charts have no pictures. Ask:

- `Chart.latestSnapshot` and `createChartSnapshot`, like `createSceneSnapshot`,
  plus a nomination on a table (`TableDataset.defaultChart`, `setDefaultChart`),
  answered by `LineageNode.snapshot` too.

Until then a table's tile has no picture.

### A plan's category from its protocol (from 2026-12-14)

The plan form (`mikro/forms/schedule/PlanEventForm.tsx`) plans a protocol, but
`CreatePlannedEventInput.category` defaults to `PROCEDURE` and `Protocol` says
nothing of whether it is a measurement. Ask: **default `category` from the
protocol** (or a `Protocol.category`), so a planned imaging session is a
MEASUREMENT plan. Until then every plan from the form is sent without a
category (the PROCEDURE default).

### Atlas descriptors for registration functions (from 2026-12-14)

The register dialog (`mikro/forms/atlas/RegisterInAtlasForm.tsx`) lists the rekuest
functions that take the pair `f(ArrayDataset, Atlas, ...)`, sending both with their
`descriptors` (`AtlasRegistrationPair` query), so a port's `requires` narrows the
list. `@mikro/atlas` (`Atlas.key`) has shipped: a function can ask for one atlas.
Left:

- **`@mikro/species`** on Atlas (the species kind's key) for functions that work on
  any atlas of one species; and maybe `@mikro/atlas_resolution` (µm) if aligners
  differ by it.
- **The dataset's "type"**: `@mikro/n_space_axes` / `@mikro/n_channels` already say
  volume vs plane. If functions also need what was imaged (a coronal slice vs a
  whole brain), a dataset descriptor for the measured specimen's kind
  (`@mikro/measures`, the kind key, from its MEASURES mention).

Until then a function can narrow by atlas, not by species or by what was imaged.

### Several samples in one image (from 2026-12-10)

A plate or a tiled slide measures several specimens, each through an anchor.
When `start` is an annotation, `subjects` and `markingOptions` could keep only
the samples whose anchor region contains the shape. Until then the picker asks
the user which sample to mark in (`SamplePicker`) and always passes `within`.

### Open questions about refining an edge (from 2026-09-17, still unanswered)

Not asks yet; the registration save depends on the answers
(`mikro/components/registration/hooks/useRegistrationSave.ts`).

- Does `updateTransformation({ affine })` work on a BY_DIMENSION edge (through
  `part`), and does it bump the edge's `version`?
- Can an INFERRED edge (read from metadata) be updated, or only replaced?
- Would an atomic replace be possible — `updateTransformation` accepting a
  `TransformInput` — so a change of kind is one call instead of
  create-then-delete, which can leave two rival edges if the delete fails?
