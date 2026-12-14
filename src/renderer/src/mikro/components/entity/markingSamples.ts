import { KindCategory, type MarkingSamplesQuery, type RuleMode } from "@/mikro/api/graphql";

/**
 * Where a shape's structures are: the sample the data under it measures. Shared by
 * the annotate tools' marking target and a shape's "What is this?" (`MarkingSearch`).
 */

/**
 * A place structures are in: a SPECIMEN, with what its kind may hold (`contains`, their
 * ids, and whether that is a suggestion or a rule).
 */
export type MarkingPlace = {
  id: string;
  name: string;
  kindId: string;
  kindLabel: string;
  category: KindCategory;
  contains: string[];
  containsMode: RuleMode;
};

/** A sample the data measures, with the wider places it is part of. */
export type MarkingSample = MarkingPlace & { sample: MarkingPlace | null; subject: MarkingPlace | null };

type Container = NonNullable<MarkingSamplesQuery["subjects"][number]["mention"]["entity"]>;
type Ref = Pick<Container, "id" | "name" | "kind">;

const placeOf = (entity: Ref): MarkingPlace => ({
  id: entity.id,
  name: entity.name,
  kindId: entity.kind.id,
  kindLabel: entity.kind.label,
  category: entity.kind.category,
  contains: entity.kind.contains.map((kind) => kind.id),
  containsMode: entity.kind.containsMode,
});

const MEASURED = new Set<KindCategory>([KindCategory.Specimen]);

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
