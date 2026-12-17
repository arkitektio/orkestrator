import { AnnotationRelation, LineageEdgeKind, Origin, TransformKind, ValueRelation } from "@/mikro/api/graphql";
import type { LineageEdgeData, LineageState } from "./lineageGraph";

/**
 * What a step between two objects IS, by fixed rules. The canvas, its filter
 * and the panel all ask here, so they always use the same word for it.
 *
 * 1. A file link is **Imported** or **Exported**.
 * 2. A shape made from a shape is called by how: **Refined**, **Converted**,
 *    **Split**, **Merged**. Shapes drawn on data are **Judged on** it.
 * 3. Any other derivation is called by what happened to the values:
 *    **Measured**, **Labelled**, **Processed** (same quantity, new numbers) or
 *    **Same values** (a crop, a reorder).
 * 4. Where nobody said, it is **Judged** if a person made it, else **Derived**.
 *
 * Three things are said beside that word, never instead of it: a person made
 * it (the person icon), it cannot be placed through (the dashed line), and what
 * did it (the line below: the function its task ran, and the app).
 */
export type StepTypeId =
  | "imported"
  | "exported"
  | "refined"
  | "converted"
  | "split"
  | "merged"
  | "shape-derived"
  | "judged-on"
  | "measured"
  | "labelled"
  | "processed"
  | "same-values"
  | "judged"
  | "derived";

export const STEP_TYPES: Record<StepTypeId, { label: string; means: string }> = {
  imported: { label: "Imported", means: "Read in from a file." },
  exported: { label: "Exported", means: "Written out to a file." },
  refined: { label: "Refined", means: "The same kind of shape, its outline improved." },
  converted: { label: "Converted", means: "The same thing drawn as another kind of shape." },
  split: { label: "Split", means: "One of several shapes cut out of the other." },
  merged: { label: "Merged", means: "One shape joined from several." },
  "shape-derived": { label: "Shape from shape", means: "A shape made from another shape." },
  "judged-on": { label: "Judged on", means: "Shapes a person drew looking at this data." },
  measured: { label: "Measured", means: "Measurements taken from the data." },
  labelled: { label: "Labelled", means: "The values became labels or classes." },
  processed: { label: "Processed", means: "The same quantity with new numbers." },
  "same-values": { label: "Same values", means: "The numbers are unchanged, as in a crop or a reorder." },
  judged: { label: "Judged", means: "Made by a person. What happened to the values was not recorded." },
  derived: { label: "Derived", means: "Made from this data. What happened to the values was not recorded." },
};

const BY_SHAPE_RELATION: Record<AnnotationRelation, StepTypeId> = {
  [AnnotationRelation.Refined]: "refined",
  [AnnotationRelation.Converted]: "converted",
  [AnnotationRelation.Split]: "split",
  [AnnotationRelation.Merged]: "merged",
};

const BY_VALUE_RELATION: Record<ValueRelation, StepTypeId> = {
  [ValueRelation.Measured]: "measured",
  [ValueRelation.Categorized]: "labelled",
  [ValueRelation.Transformed]: "processed",
  [ValueRelation.Identical]: "same-values",
};

const isJudged = (edge: LineageEdgeData) => edge.origin === Origin.Judged;

export const stepTypeOf = (edge: LineageEdgeData): StepTypeId => {
  if (edge.kind === LineageEdgeKind.Ingest) return "imported";
  if (edge.kind === LineageEdgeKind.Export) return "exported";
  if (edge.kind === LineageEdgeKind.JudgedOn) return "judged-on";
  if (edge.kind === LineageEdgeKind.ShapeDerivation)
    return (edge.annotationRelation && BY_SHAPE_RELATION[edge.annotationRelation]) || "shape-derived";
  return (edge.valueRelation && BY_VALUE_RELATION[edge.valueRelation]) || (isJudged(edge) ? "judged" : "derived");
};

/** One step as the canvas draws it: one parent, one child, one kind of derivation. */
export type LineageStep = {
  id: string;
  source: string;
  target: string;
  type: StepTypeId;
  /** The type's word, with the count where shapes were judged ("42 shapes judged"). */
  label: string;
  /** The part the parent played, in its app's word ("traced on"). */
  role?: string;
  /** A person made it. */
  judged: boolean;
  /** No geometry survived it: nothing can be placed through. */
  unmappable: boolean;
  taskId?: string;
  /** The function its task ran, from the task's provenance token. */
  actionName?: string;
  /** That function, the same on any rekuest: what steps are grouped by. */
  actionHash?: string;
  /** Who its child was made for; like `app`, not for shapes judged on data. */
  person?: string;
  /**
   * The app that did it: the one its child was made with. Not for shapes
   * judged on data, where the child is a collection many apps may have drawn in.
   */
  app?: string;
  /** The edges it stands for: one per lens of the parent it was computed from. */
  edges: LineageEdgeData[];
};

const labelOf = (edge: LineageEdgeData, type: StepTypeId) =>
  type === "judged-on" && edge.shapeCount != null
    ? `${edge.shapeCount} ${edge.shapeCount === 1 ? "shape" : "shapes"} judged`
    : STEP_TYPES[type].label;

/**
 * The steps of a graph. Edges that would read the same (one child computed
 * from several lenses of one parent, the same way, by the same task) are one
 * step, with a line in from each lens. Judged shapes are counted per edge, and
 * a shape may be in two of them, so those are never added up.
 */
export const stepsOf = (state: Pick<LineageState, "nodes" | "edges">): LineageStep[] => {
  const steps = new Map<string, LineageStep>();
  for (const edge of Object.values(state.edges)) {
    if (!(edge.source in state.nodes) || !(edge.target in state.nodes)) continue;
    const type = stepTypeOf(edge);
    const unmappable = edge.transformationKind === TransformKind.Unmappable;
    const judged = isJudged(edge);
    const id = `step:${[
      edge.source,
      edge.target,
      edge.taskId ?? "",
      type,
      edge.role ?? "",
      judged ? "judged" : "",
      unmappable ? "unmappable" : "",
      type === "judged-on" ? edge.key : "",
    ].join("|")}`;
    const known = steps.get(id);
    if (known) {
      known.edges.push(edge);
      known.actionName ??= edge.action?.name ?? undefined;
      known.actionHash ??= edge.action?.hash;
      continue;
    }
    steps.set(id, {
      id,
      source: edge.source,
      target: edge.target,
      type,
      label: labelOf(edge, type),
      role: edge.role?.replaceAll("_", " ") || undefined,
      judged,
      unmappable,
      taskId: edge.taskId ?? undefined,
      actionName: edge.action?.name ?? undefined,
      actionHash: edge.action?.hash,
      app: type === "judged-on" ? undefined : (state.nodes[edge.target].app?.identifier ?? undefined),
      person: type === "judged-on" ? undefined : (state.nodes[edge.target].creator ?? undefined),
      edges: [edge],
    });
  }
  return [...steps.values()];
};

/** What kinds of step a group holds, most first: "Labelled ×3 · Measured". */
export const stepSummary = (steps: readonly LineageStep[]): string => {
  const counts = new Map<StepTypeId, number>();
  for (const step of steps) counts.set(step.type, (counts.get(step.type) ?? 0) + 1);
  return [...counts]
    .sort((a, b) => b[1] - a[1])
    .map(([type, count]) => (count > 1 ? `${STEP_TYPES[type].label} ×${count}` : STEP_TYPES[type].label))
    .join(" · ");
};
