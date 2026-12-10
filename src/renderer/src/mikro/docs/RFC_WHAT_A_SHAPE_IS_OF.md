# RFC: what is a shape of?

Status: **draft, for discussion.** No decision, and no implementation plan.
Opened 2026-12-10.

## Summary

A shape (an `Annotation`) lives in a scene's world. Placing it there is settled
and not up for discussion here. What this RFC asks is a different question:
**which data, and through that data which sample, a shape is of**. Marking a
shape as a structure ("soma of Neuron 7", in Slice 3) needs that answer. Today
mikro derives it from the shape's collection, and for a scene's shapes that
answer is always "nothing". This document sets out the ways mikro could answer
it instead, and what each would cost.

## How the question comes up

- Shapes MARK structures: a feature of a STRUCTURE entity, through a MARKS
  mention. Structures are part of a sample (`partOf`), a SPECIMEN or a SUBJECT
  that data MEASURES.
- To offer the right structures, or to file a new one, mikro needs the sample
  behind a shape. Three things ask the same question:
  - `subjects(start: { kind: ANNOTATION })`, which the Knowledge sidebar uses;
  - `markingOptions(start: ANNOTATION)`, the "What is this?" list on a shape's
    card;
  - the default of `NewEntityInput.partOf`, which says where a structure made
    with its first mark is filed.
- All three read "the image under the shape's collection" off the collection's
  `derivedFrom`. A collection made by a scene has one edge, an identity into the
  scene's world, and no image behind it. So every shape drawn in a scene answers
  "of no sample", even over an image that plainly measures Sample 125.

The annotate tools' tool-bar picker works today only because it starts from the
scene's data layer, not from a shape.

## What the model says today

- **Placement.** A scene's shapes are registered into its world, never into one
  dataset. `AnnotationLensRelation.DRAWN_ON` ("the collection has an edge into
  the data") is deprecated because it "missed every calibrated image".
- **Where a shape lies** is computed: `OVERLAPS`, `INSIDE`, `CROSSES_EDGE`,
  `REACHABLE` between a shape and a lens, in the nearest space both reach.
- **`Annotation.tracedOn`** is the lens the shape was traced on: the channel or
  layer the person was looking at. It is documented as metadata only: it
  neither pins nor places the shape. `TRACED_ON` as a relation is deprecated.
  The scene sends the data layer's lens as `tracedOn` on every draw.
- **Computed collections** (a segmentation's shapes, a converter's) do have
  `derivedFrom` edges back to their image, so collection lineage works for them.

## The question underneath

There are two different questions about a shape:

1. **Where is it?** That is geometry, and the world answers it.
2. **What is it of?** That is meaning: which image, and so which sample.

Today the second question is answered with machinery built for the first, or by
nothing at all. The options below differ in which kind of fact answers it: a
stored one, or a computed one.

## Options

### A. A shape belongs to a dataset

Collections are owned by a dataset again and registered into its space. "What
is it of" is then "its dataset", and lineage does the rest.

- For: the simplest model to reason about. One image, one sample. No
  resolution at all.
- Against: it undoes the move to world-registered shapes. A shape across tiles,
  across a registered stack or across correlative LM and EM has no single
  dataset. It brings back the calibrated-image failure that `DRAWN_ON` was
  deprecated for, and it means migrating every scene collection.

### B. A shape points to a dataset (`tracedOn`, promoted)

Shapes stay in the world. The lens recorded at draw time becomes the first
answer to "what is it of": `tracedOn` → its dataset → lineage → sample.

- For: nothing moves. The fact is already stored on every scene draw. It's
  cheap and deterministic, and it doesn't change when someone re-registers.
- Against: the answer depends on which layer was the data layer when the shape
  was drawn. Shapes from tasks or imports usually have no `tracedOn`. A shape
  traced across tiles names only one of them. It also gives a field documented
  as "metadata only" a meaning it was explicitly denied.

### C. Overlap decides

Shapes stay in the world. The data under a shape is the lenses it OVERLAPS (or
is INSIDE), resolved on read, then lineage → sample.

- For: right in space, and it needs no stored fact. It covers shapes from any
  source, drawn or imported. It is consistent with how the model already
  answers "where" (`relatedTo`).
- Against: it is computed on every read. It is ambiguous wherever images stack
  (channels, tiles, a registered pair), which can mean several samples. It is
  only as good as the registration, and the answer can change when someone
  re-registers.

### D. A shape names its sample

Shapes stay in the world. The sample (or the dataset) is stored explicitly on
the shape or on its collection when it is drawn or imported, and the user can
correct it.

- For: the meaning is a fact, not an inference. It's stable, cheap, and can be
  edited when it's wrong.
- Against: it is one more thing to keep true. It needs a default at draw time,
  which is A, B or C again. And it says nothing about a shape whose sample
  changes along its length.

### Combinations

These options can be stacked into an order of steps, for example B, then
collection lineage, then C. A stored answer wins where there is one, and a
computed one fills the gaps. Ordered steps add a rule to explain: the answer can
come from different places for two shapes side by side.

## Comparison

| | A dataset owns | B `tracedOn` | C overlap | D names its sample |
|---|---|---|---|---|
| Shapes across several images | no | names one | yes | one sample |
| Stable under re-registration | yes | yes | no | yes |
| Shapes from tasks and imports | via lineage | usually missing | yes | needs a default |
| Cost on read | none | one hop | a spatial query | none |
| Change to today's model | large | a field's meaning | none | a new field |

## Questions to settle first

1. **How often does one shape span more than one image?** If almost never, A or
   B is honest. If it's routine (neurons across tiles), only C or D carry it.
2. **May re-registering an image change what a shape is of?** If not, the
   answer must be stored (A, B, D). If it may, C.
3. **Does a shape always lie in one sample?** If yes, D (or B) can store it. If
   shapes cross samples (a cut through two wells, a path across serial
   sections), the sample is a property of the parts, and none of the options
   express it yet.
4. **Who corrects a wrong answer, and where?** A stored answer can be edited. A
   computed one can only be overridden.
5. **Do imported and computed shapes need the same answer as drawn ones,** or
   is collection lineage enough for them?

## Ways to learn before deciding

These are not a plan, just observations that would make the choice easier:

- Count how often a scene shape's `tracedOn` dataset and its OVERLAPS set
  disagree, or how often OVERLAPS names more than one sample. This answers
  questions 1 and 3 with data.
- Count scene shapes with no `tracedOn`. That is how much B leaves to something
  else.

## Out of scope

- Where shapes are placed. They stay in the world under every option above,
  except A.
- How marking works (features, MARKS mentions, `markingOptions`). That is
  settled. This RFC only concerns the sample it resolves against.
- An implementation plan. This document is for discussion.

## Related

- `SERVER_SIDE_SUGGESTIONS.md`, "Marking structures while annotating": the
  near-term ask (overlap) that this RFC may revise.
- `mikro/components/scene/COORDINATE_SYSTEMS.md`: why shapes live in the world.
