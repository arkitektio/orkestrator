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
