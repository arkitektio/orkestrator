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

### Channel labelling: only stains applied to what was measured (from 2026-12-12)

`channelLabelling(dataset)` labels dataset 587 ("Synpo CFP G CA1 neu.lif",
which measures F2 demo3-3 S4) wrongly. Its c0, "Leica/ECFP", reads
"detects antiRBAlexa468 (NAME)" and "shows rbB4Spec (DERIVED)". The sample's
only staining on record is Immunostaining GFP: chicken anti-GFP, then goat
anti-chicken Alexa 488. Nothing applied antiRBAlexa468 to it.

- **DERIVED:** draw a shown kind only from stains applied to a measured
  entity (or something it is part of / was made from) before `acquiredAt`.
  The reagent catalogue (what bears what, what binds what) should not count
  on its own. `ShownKind.events` should then never be empty for DERIVED.
- **NAME:** match a channel's label against the fluorophores the sample's
  stains carry first. "ECFP" should not land on an Alexa 468 conjugate.
  Say which label or alias matched (`DetectedFluorophore.matched: String`).
- Until then the channel card lists each DERIVED claim's staining events with
  whom they were done to. A claim with none is flagged "No staining on record
  applied this".

### What an event leaves out, by role (from 2026-12-12)

The lineage graph (`mikro/components/entitygraph`, the Lineage view of
`/mikro/entitygraph/…`) draws each event as a step with a port per role:
what went in on top, what came out or carried on at the bottom. The picture
ends on steps, and each port opens one step further back or forth. A port
knows what is waiting on it only for participants already sent. For the rest
it can only guess from the event's `hasMore`: `EntityGraphNode.more` counts
what is left out by edge kind (`+12 PARTICIPATES`), not by role. So every
port of an unfinished event shows a "+" that may bring nothing.

- `EntityGraphMore.role: String` and `direction: RoleDirection`, set for
  PARTICIPATES (and MADE_FROM): how many are left out in each role of an
  event, so a port says "+12 slices" or nothing.
- Roles with no participant sent at all should come too, so their port can be
  drawn and opened. These are the empty rows: a role with `count` > 0.

Until then every port of an event with `hasMore` shows a plain "+". A role
none of whose participants were sent has no port; the step's own "+" brings
in all of its roles.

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
  be left out). The same pair on `EntityFilter`, so a kind's table can follow.
- `EntityKindOrder.lastMeasured: Ordering`: by the start of the latest such
  measurement, never-measured kinds last in either direction.
- `EntityKind.lastMeasured: DateTime` (null when never): the card says "last
  measured 3 days ago", so the order can be read off the cards.

Only what the caller may see counts (as everywhere: a withheld entity or event
does not make its kind "measured"). Until then the page has no measured pill,
no "Measured between" range and no "Last measured" sort; the client adds them
in its filter row (`mikro/components/knowledge/filters.tsx`) once the fields
are in the schema. Note: the generated mikro client still has the old
`MeasurementEvent` types, while the live schema has merged them into `Event`;
`pnpm mikro` has to work again before these fields can be picked up.

### How many of a kind there are (from 2026-12-11)

The Knowledge page (`mikro/pages/CategoryKindsPage.tsx`: Specimens, Structures,
Reagents) lists kinds as cards. Each card should say how many there are: "Mouse
· 17", "Anti-MAP2 · 3 lots". Nothing on `EntityKind` says it, and counting by
listing each kind's entities is one query per card.

- `EntityKind.entityCount: Int!`: its current entities (not archived), the ones
  the caller may see.
- `EntityKindOrder.entityCount: Ordering`, so a tab can put the kinds with the
  most first.

Until then the cards show no count.

### Marking structures while annotating: what is left (from 2026-12-10)

`markingOptions`, `CreateInstanceMentionInput.newEntity`, `Entity.sample` /
`subject` and `EntityFilter.placed` have shipped. The annotate tools' marking
target (`mikro/components/scene/features/annotations/marking/`) and
`LinkFeature` use them. Four asks are left:

- **Find the image under a shape by overlap, not by the collection's edge.**
  Most urgent: without it, a scene's shapes can't be marked. `subjects(start:
  { kind: ANNOTATION })` answers with "what the image under its collection
  measures", read off the collection's `derivedFrom`. A collection minted by a
  scene has one edge, an identity into the scene's world, and no image behind
  it. So every scene shape answers with no sample: the shape card's "What is
  this?" says "of no sample yet" even when dataset 22 measures Sample 125. This
  is the mistake `AnnotationLensRelation.DRAWN_ON` was deprecated for. When
  `start` is an ANNOTATION (or a collection), resolve the data under it as the
  lenses the shape OVERLAPS (`lenses(filters: { relatedTo: { annotation,
  relation: OVERLAPS } })`) and walk lineage up from their datasets. Several
  images measuring different samples is the "several samples" case below. Put
  the same resolution behind `markingOptions(start: ANNOTATION)` and the
  `NewEntityInput.partOf` default, which use the same words. The ask is
  OVERLAPS (or INSIDE): not `tracedOn`, and not the collection's edge. Whether
  a shape should instead point to or belong to a dataset is an open question in
  `mikro/docs/RFC_WHAT_A_SHAPE_IS_OF.md`, not part of this ask. Until then the
  scene's tool-bar picker works, because it starts from the data layer's
  dataset, but marking an existing shape from its card does not.
- **Place a structure when it is first marked.** When a MARKS mention is
  created for a STRUCTURE whose `partOf` is null, set `partOf` to the sample
  the source's data measures, behind a flag
  `CreateInstanceMentionInput.place: Boolean`. Linking an existing structure
  from a shape's card (`LinkFeature`) would then place it too. Until then only
  structures made with `newEntity` get a `partOf`.
- **Say what a structure is part of after it was made.** Add
  `UpdateEntityInput.partOf: ID` (null takes it out). The shape card's
  one-click relate menu (`mikro/components/entity/RelateMenu.tsx`) should offer
  "is part of" next to the curated relations: AIS 9 is part of Neuron 7, a
  nucleus part of its cell. Refuse a cycle, and refuse moving a structure out
  of its sample's tree unless asked. Until then `partOf` can only be set when
  an entity is made, and the menu offers only the relation types its kind
  takes up.
- **Several samples in one image.** A plate or a tiled slide measures several
  specimens, each through an anchor. When `start` is an annotation, `subjects`
  and `markingOptions` could keep only the samples whose anchor region contains
  the shape. Until then the picker asks the user which sample to mark in
  (`SamplePicker`) and always passes `within`.

### What a reagent is used in, and which lots are in use (from 2026-12-08)

The reagent page (`mikro/pages/ReagentPage.tsx`) should say which protocols use
the reagent, list its last few uses, and show its active lots: those used
recently. None of the three can be asked for today: `ProtocolFilter.playableBy`
takes an entity and every protocol's implicit `reagent` role admits any
reagent, `ProtocolEventFilter.entity` takes one entity, and nothing on
`Entity` says when it was last used.

- `ProtocolFilter.kind: ID`: protocols whose current version has a role naming
  this kind (its key in `ProtocolRole.kinds`). For "Used in".
- `ProtocolEventFilter.kind: ID`: current events that an entity of this kind
  took part in, in any role. With `ordering: [{ start: DESC }]` and a
  `pagination: { limit: 5 }` this gives "Recent uses"; each event's
  `participants` already carry the lot and its amount.
- `Entity.lastUsed: DateTime` (the start of the latest current event it took
  part in, or null), `EntityFilter.usedAfter: DateTime` and an
  `EntityOrder.lastUsed`: "Active lots" are the kind's entities used in the
  last 90 days, most recently used first.

Until then the page shows all lots and preps, newest first
(`KindEntityTable`), and no "Used in", "Recent uses" or "Active lots"
section.

### Open questions about refining an edge (from 2026-09-17, still unanswered)

Not asks yet; the registration save depends on the answers
(`mikro/components/registration/hooks/useRegistrationSave.ts`).

- Does `updateTransformation({ affine })` work on a BY_DIMENSION edge (through
  `part`), and does it bump the edge's `version`?
- Can an INFERRED edge (read from metadata) be updated, or only replaced?
- Would an atomic replace be possible — `updateTransformation` accepting a
  `TransformInput` — so a change of kind is one call instead of
  create-then-delete, which can leave two rival edges if the delete fails?

## rekuest

### Only people's tasks on an object (from 2026-12-12)

Every datum page's bar (`rekuest/human/AssignTrack.tsx`, the `TasksOn` query)
shows the open tasks acting on the object as chips, a person's with their lok
avatar, next to "Assign". It should show only what people were asked to do:
the open tasks on a HUMAN agent. `TaskFilter` can say `actedOn` and
`isDone: false` but not what kind of agent the task is on.

- `TaskFilter.agentKind: AgentKind` (or `[AgentKind!]`): only tasks whose
  agent is of this kind.

Until then the bar shows every open task on the object: people's with their
avatar, apps' with the action's logo.
