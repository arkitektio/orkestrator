import { AnnotationKind, KindCategory, type MarkingSamplesQuery } from "@/mikro/api/graphql";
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

/** A place structures are in: a SPECIMEN or a SUBJECT. */
export type MarkingPlace = { id: string; name: string; kindLabel: string; category: KindCategory };

/** A sample the data measures, with the wider places it is part of. */
export type MarkingSample = MarkingPlace & { sample: MarkingPlace | null; subject: MarkingPlace | null };

type Container = NonNullable<MarkingSamplesQuery["subjects"][number]["mention"]["entity"]>;
type Ref = Pick<Container, "id" | "name" | "kind">;

const placeOf = (entity: Ref): MarkingPlace => ({
  id: entity.id,
  name: entity.name,
  kindLabel: entity.kind.label,
  category: entity.kind.category,
});

const MEASURED = new Set<KindCategory>([KindCategory.Specimen, KindCategory.Subject]);

/**
 * The samples the data measures, as mikro picks one: the nearest depth only,
 * and the most specific there. A dataset said to measure both a slice and the
 * mouse it was cut from is the slice's. Two left (a plate of wells) are for
 * the user to choose between; mikro refuses to guess, and so does this.
 */
export const samplesOf = (subjects: MarkingSamplesQuery["subjects"]): MarkingSample[] => {
  const measured = subjects.filter((subject) => MEASURED.has(subject.mention.entity.kind.category));
  if (measured.length === 0) return [];
  const nearest = Math.min(...measured.map((subject) => subject.depth));
  const seen = new Map<string, MarkingSample>();
  for (const { depth, mention } of measured) {
    if (depth !== nearest || seen.has(mention.entity.id)) continue;
    const { entity } = mention;
    seen.set(entity.id, {
      ...placeOf(entity),
      sample: entity.sample ? placeOf(entity.sample) : null,
      subject: entity.subject ? placeOf(entity.subject) : null,
    });
  }
  const samples = [...seen.values()];
  const wider = new Set(samples.flatMap((sample) => [sample.sample?.id, sample.subject?.id]).filter(Boolean));
  return samples.filter((sample) => !wider.has(sample.id));
};

/**
 * Where structures of a sample can be: the sample itself first, then what it
 * is part of. A neuron traced through serial sections is the animal's, not
 * one slice's, so the animal is offered too.
 */
export const scopesOf = (sample: MarkingSample): MarkingPlace[] => {
  const scopes: MarkingPlace[] = [sample];
  for (const wider of [sample.sample, sample.subject]) {
    if (wider && !scopes.some((scope) => scope.id === wider.id)) scopes.push(wider);
  }
  return scopes;
};

/** `soma of Neuron 7`, `Neuron 7` for the whole of it. */
export const markingLabel = (featureLabel: string | null, thing: string): string =>
  featureLabel ? `${featureLabel} of ${thing}` : thing;
