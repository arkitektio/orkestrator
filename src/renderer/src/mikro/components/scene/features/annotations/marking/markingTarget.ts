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

/** The shape kind a tool draws; null for the pointer tools, which draw nothing. */
export const annotationKindOfTool = (tool: AnnotateTool | null | undefined): AnnotationKind | null => {
  if (tool === "BRUSH") return AnnotationKind.Path;
  return isDrawingTool(tool) ? DRAWING_TOOL_TO_ROI_KIND[tool] : null;
};

/** Whether a shape of this kind marks the target: one picked for any shape marks every one. */
export const marksDrawn = (target: MarkingTarget, drawn: AnnotationKind): boolean =>
  target.offeredFor === null || target.offeredFor === drawn;

export { markingLabel, samplesOf, scopesOf, type MarkingPlace, type MarkingSample } from "@/mikro/components/entity/markingSamples";
