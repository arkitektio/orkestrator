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

## alpaka

### Rooms by who opened them (from 2026-12-14)

A model's Chat tab (`alpaka/sidebars/StructureRoomsSidebar.tsx`) should open on the
user's OWN newest conversation about the object, and on a new chat (room opened
with the first message) when they have none. `RoomFilter` has `talkingAbout` but
nothing about the creator. Ask:

- **`RoomFilter.mine: Boolean`** (rooms the calling user created), or
  `creator: ID` (a user's `sub`). With `talkingAbout` and
  `ordering: lastMessageAt DESC`, `limit: 1` is the room to open.

Until then the tab opens on the newest room about the object, whoever opened it.

---

## lok

### The services a hub runs, without its health report (from 2026-12-18)

Kabinet's "Services it talks to" (`kabinet/components/HubCompatibility.tsx`)
matches an app's flavour requirements against the hub the session was granted
into (`mycontext.hub`). lok lists a hub's instances only inside its latest
health report, so a hub that never reported shows "unknown" for every
service, and an instance missing from one report vanishes from the matrix.
Ask:

- **`Hub.instances: [ServiceInstance!]!`**: the instances the hub runs, each
  with `release { version service { identifier } }`, independent of health.

Until then `lok.hubServices` (`lok/operations.ts`) reads them off
`latestHealth.instances`.

## mikro

### The setups a part is or was on (from 2026-12-28)

- **Add:** `Part.setups: [SetupPart!]!` and `SetupPart.setup: Setup!`: the setups `setSetupParts` put
  it on, with `since` and `until`.
- **Why:** the part page (`/mikro/parts/:id`) puts a part on a setup, but cannot say which it is on.
  A setup lists its parts; a part does not know its setups.
- **Until then:** the page shows only the setups of the instruments that have the part
  (`Part.instruments.setup`). A part put on a setup directly is seen on the setup's page.

### When data was taken, said while linking it (from 2026-12-28)

Linking an image to its sample (`mikro/components/entity/LinkFeature.tsx`)
makes a measurement over the time its recording says, which is right and needs
nothing more. When the recording says no time, the measurement has none, and
the person linking usually knows it. Ask:

- **`CreateInstanceMentionInput.start` / `.end: DateTime`** (MEASURES): the
  time of the measurement this mention makes, for data whose recording says
  none. Refused when `measurement` is given or the data already has one.
  `recordEvent` takes a `start`, but its `measured` takes no `newEntity`, so a
  new sample could not be made in the same transaction.

Once it ships, the "doesn't say when this was taken" line
(`RecordedTime.tsx`) becomes a date field. Until then it only says so, and the
time can be set afterwards by editing the measurement.

### Short names for antibodies and other reagents (from 2026-12-28)

Each layer's row (`LayerLegend.tsx`), and the legend over the picture when it is on (`ChannelLegend.tsx`), say what the colours show: per colour the
target it shows, and on hover the antibodies and the dye it is shown by. A kind
has only its full `label`, so the line has no room for "NeuN  rabbit anti-NeuN ·
Alexa Fluor 488". Papers write "αNeuN · AF488". Ask:

- **`EntityKind.shortLabel: String!`**: what it is called where there is no
  room. As typed (`shortLabel` on `createEntityKind`, `updateEntityKind` and
  `ensureEntityKind`), else worked out, else its `label`:
  - an antibody, from its BINDS (and the species it was raised in, where it
    binds another species' IgG): `rabbit anti-NeuN` → `αNeuN`,
    `goat anti-rabbit IgG` → `GαRb`;
  - a conjugate, with the short name of what it BEARS:
    `goat anti-rabbit Alexa Fluor 488` → `GαRb-488`;
  - a dye by its usual abbreviation: `Alexa Fluor 488` → `AF488`,
    `Alexa Fluor 568` → `AF568`, `ATTO 647N` stays.
- **`ChannelReading.shortName: String`**: the legend's line as one string,
  from the same parts (`NeuN (αNeuN · AF488)`), so an export or another app
  labels a figure the same way. Null when nothing is known of the channel.

Until then the line says only the target, and the full labels are on hover. The client shortens nothing itself: guessing
from the text of a label goes wrong for every one not written "X anti-Y".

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

### Every dye on the sample, with how it got there (from 2026-12-28)

The client no longer walks a sample's events to work out its dyes; what
`channelLabelling` says is all it shows. Two things went with it from the
Channels section (`ChannelsSection.tsx`): how a dye with no target came to be
in the sample ("carried by Mouse 7, made from Ai14"), and the offer to fetch a
full spectrum for a dye that no channel was matched to. Ask:

- **`ChannelLabelling.dyes: [SampleDye!]!`**: every fluorophore on the sample
  when it was imaged, as the matching sees it: `kind`, `events` (the steps that
  put it on), `carriedBy: [Entity!]!` (what has it by itself), and `encodedBy:
  EntityKind` (the DNA it is made from) with `missing: [EntityKind!]!` (what
  that needs and is not on record, a Cre).

Until then neither is shown, and "nothing fluorescent on the sample" cannot be
told from "nothing that fits".

### The derivation key on every lineage tile (from 2026-12-18)

Names are deprecated for derived datasets: a derived container is called by
its `key` (`DerivationKey`, what the app that made it calls this output:
`mask`, `stitched`). The lineage canvas (`mikro/components/lineage`) titles
every tile by `LineageNode.name`, because the walk does not carry the key:
`LineageNode.key` is the walk's own `<kind>:<id>`. Ask:

- **`LineageNode.derivationKey: DerivationKey`**: the container's `key`,
  answered in the walk, so a graph of 40 tiles stays one request. `root` on a
  root; null for a file, a shape, an entity or a kind.
- The same on **`LineageRef`** and **`MeasuredNode`**, which the "Measured"
  rows (`MeasuredSection.tsx`) and the derived-data picker
  (`forms/collaboration/DerivedLineageGraph.tsx`) title by name too.

Once it ships, a derived tile is titled by its key (the step labels, the tab
label and the "fold all" button with it), and a root (`root`) or a file keeps
its name. Until then every tile shows its name; the client does not fetch each
container to read its key.

### A picture on every lineage tile (from 2026-12-17)

The lineage canvas (`mikro/components/lineage`) should show each tile as a
picture of its data: an array dataset as its scene, a table as its chart.
`LineageNode` carries no picture, and charts have no pictures at all. Ask:

- **`LineageNode.snapshot: SceneSnapshot`**: for an array dataset, the same
  answer as `ArrayDataset.latestSnapshot`; for any other container, the
  picture of the scene or chart it nominates. Null without one. Answered in the
  walk, so a graph of 40 tiles stays one request.
- **Chart pictures**: `Chart.latestSnapshot` (and `createChartSnapshot`, like
  `createSceneSnapshot`), plus a nomination on a table (`TableDataset.defaultChart`,
  `setDefaultChart`), so a table has a chart to take its picture from.

Until then only the one tile that is unfolded (selected) shows a picture,
from the dataset's own `latestSnapshot` (`TileDetails.tsx`, `ScenePicture`).
Every other tile draws its array schematic, and tables draw no picture.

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

### Kinds by when they were measured (from 2026-12-12)

The Knowledge page (`mikro/pages/CategoryKindsPage.tsx`: Specimens, Structures,
Reagents) should narrow and sort its kinds by measurement: only the kinds
measured at all (or never), the kinds measured between two dates, the most
recently measured first. "Which kinds of specimen did we image last month?"
Nothing on `EntityKind` says it, and finding it from the events is one query
per kind.

"Measured" means what `EventFilter.entity` already means: a current
MEASUREMENT event measures an entity of the kind (current, not archived) or
anything that entity is made of, so a mouse counts as measured when one of its
slices was imaged. "When" is the event's `start` (an event with no `start`
counts for `measured`, not for a time window or the order).

- `EntityKindFilter.measured: Boolean`: true, only kinds with at least one
  such measurement; false, only kinds with none.
- `EntityKindFilter.measuredAfter: DateTime` / `measuredBefore: DateTime`:
  only kinds with a measurement that started in the window (either bound may
  be left out). (`EntityFilter.measured` / `measuredAfter` / `measuredBefore`,
  `EntityOrder.lastMeasured` and `Entity.lastMeasured` have shipped: a kind's
  table can follow once the kind-level fields are here.)
- `EntityKindOrder.lastMeasured: Ordering`: by the start of the latest such
  measurement, never-measured kinds last in either direction.
- `EntityKind.lastMeasured: DateTime` (null when never): the card says "last
  measured 3 days ago", so the order can be read off the cards.

Only what the caller may see counts (as everywhere: a withheld entity or event
does not make its kind "measured"). Until then the page has no measured pill,
no "Measured between" range and no "Last measured" sort; the client adds them
in its filter row (`mikro/components/knowledge/filters.tsx`) once the fields
are in the schema.

### How many of a kind there are (from 2026-12-11)

The Knowledge page (`mikro/pages/CategoryKindsPage.tsx`: Specimens, Structures,
Reagents) lists kinds as cards. Each card should say how many there are: "Mouse
· 17", "Anti-MAP2 · 3 lots". Nothing on `EntityKind` says it, and counting by
listing each kind's entities is one query per card.

`EntityKind.entityCount` has shipped; the cards show it ("17 recorded", the
`GetKindCards` query). Left:

- `EntityKindOrder.entityCount: Ordering`, so a tab can put the kinds with the
  most first.

Until then there is no "Most" sort.

### Marking structures while annotating: what is left (from 2026-12-10)

`markingOptions`, `CreateInstanceMentionInput.newEntity` / `place`, `Entity.sample`
/ `subject`, `EntityFilter.placed` and `MarkableInInput.ownKind` have shipped. The
annotate tools' marking target (`mikro/components/scene/features/annotations/marking/`)
and `LinkFeature` use them. Two asks are left:

- **Say what a structure is part of after it was made.** Add
  `UpdateEntityInput.partOf: ID` (null takes it out). The shape card's
  one-click relate menu (`mikro/components/entity/RelateMenu.tsx`) should offer
  "is part of" next to the curated relations: AIS 9 is part of Neuron 7, a
  nucleus part of its cell. Refuse a cycle, and refuse moving a structure out
  of its sample's tree unless asked. Until then `partOf` can only be set when
  an entity is made (or placed by `place`), and the menu offers only the
  relation types its kind takes up.
- **Several samples in one image.** A plate or a tiled slide measures several
  specimens, each through an anchor. When `start` is an annotation, `subjects`
  and `markingOptions` could keep only the samples whose anchor region contains
  the shape. Until then the picker asks the user which sample to mark in
  (`SamplePicker`) and always passes `within`.

### Open questions about refining an edge (from 2026-09-17, still unanswered)

Not asks yet; the registration save depends on the answers
(`mikro/components/registration/hooks/useRegistrationSave.ts`).

- Does `updateTransformation({ affine })` work on a BY_DIMENSION edge (through
  `part`), and does it bump the edge's `version`?
- Can an INFERRED edge (read from metadata) be updated, or only replaced?
- Would an atomic replace be possible — `updateTransformation` accepting a
  `TransformInput` — so a change of kind is one call instead of
  create-then-delete, which can leave two rival edges if the delete fails?
