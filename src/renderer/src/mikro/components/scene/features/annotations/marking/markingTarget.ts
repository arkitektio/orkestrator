import { AnnotationKind } from "@/mikro/api/graphql";
import { DRAWING_TOOL_TO_ROI_KIND, isDrawingTool, type AnnotateTool } from "../roiDrawingStore";

/**
 * What the annotate tools mark while armed: a feature of a STRUCTURE inside the
 * sample the scene's data measures. Every shape drawn is then said to be it (a
 * MARKS mention). Specimens and subjects are never targets: data MEASURES them,
 * shapes mark what is found within them.
 *
 * `offeredFor` is the shape kind the target was picked for. A feature's
 * linkables may take only some kinds of shape (a soma: a point), so a shape of
 * another kind is drawn but not marked, and the picker says so, rather than
 * every shape being refused by the server.
 */
export type MarkingTarget =
  | {
      type: "existing";
      entity: string;
      feature: string;
      /** `soma of Neuron 7`; the thing's name for the whole of it. */
      label: string;
      offeredFor: AnnotationKind | null;
    }
  | {
      type: "new";
      kind: string;
      kindLabel: string;
      feature: string;
      /** `soma`; null for the whole of it. */
      featureLabel: string | null;
      /** `soma of a new Neuron`. */
      label: string;
      /** The sample new ones go into. */
      within: string;
      /** A new one for every shape (counting somata); else the first shape makes it and the rest mark it. */
      every: boolean;
      offeredFor: AnnotationKind | null;
    };

/** How many lately picked targets the tool's popover offers as pills. */
export const MAX_RECENT_MARKINGS = 4;

/** Which target this is, whatever it was picked for: the same structure's feature, or the same new kind's. */
export const markingKey = (target: MarkingTarget): string =>
  target.type === "existing"
    ? `existing:${target.entity}:${target.feature}`
    : `new:${target.kind}:${target.feature}:${target.within}`;

/**
 * A target as the pill shows it, `feature | structure`: "soma | Neuron 7", "whole | new
 * Neuron". An existing one's label is `markingLabel(feature, thing)`, so the feature is
 * what comes before its first " of " (none for the whole of it).
 */
export const markingPill = (target: MarkingTarget): { feature: string; thing: string } => {
  if (target.type === "new") return { feature: target.featureLabel ?? "whole", thing: `new ${target.kindLabel}` };
  const cut = target.feature === "general" ? -1 : target.label.indexOf(" of ");
  return cut > 0
    ? { feature: target.label.slice(0, cut), thing: target.label.slice(cut + 4) }
    : { feature: "whole", thing: target.label };
};

/** The shape kind a tool draws; null for the pointer tools, which draw nothing. */
export const annotationKindOfTool = (tool: AnnotateTool | null | undefined): AnnotationKind | null => {
  if (tool === "BRUSH") return AnnotationKind.Path;
  return isDrawingTool(tool) ? DRAWING_TOOL_TO_ROI_KIND[tool] : null;
};

/** Whether a shape of this kind marks the target: one picked for any shape marks every one. */
export const marksDrawn = (target: MarkingTarget, drawn: AnnotationKind): boolean =>
  target.offeredFor === null || target.offeredFor === drawn;

export { markingLabel, samplesOf, scopesOf, type MarkingPlace, type MarkingSample } from "@/mikro/components/entity/markingSamples";
