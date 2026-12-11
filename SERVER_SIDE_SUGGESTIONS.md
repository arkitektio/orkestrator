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
