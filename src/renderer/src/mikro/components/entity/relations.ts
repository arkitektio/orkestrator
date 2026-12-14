import { type EntityFilter, type ListRelationFragment } from "../../api/graphql";

export type Seen = { label: string; other: ListRelationFragment["source"]; mine?: string | null; theirs?: string | null };

/** A relation as this end reads it: its label from the source, its inverse from the target. */
export const asSeenFrom = (relation: ListRelationFragment, me: string): Seen => {
  const out = relation.source.id === me;
  return {
    label: out ? relation.type.label : (relation.type.inverseLabel ?? relation.type.label),
    other: out ? relation.target : relation.source,
    mine: out ? relation.sourceFeature : relation.targetFeature,
    theirs: out ? relation.targetFeature : relation.sourceFeature,
  };
};

/** Its relations grouped by how this end reads them, in order of first appearance. */
export const groupRelations = (relations: readonly ListRelationFragment[], me: string) => {
  const groups = new Map<string, { relation: ListRelationFragment; seen: Seen }[]>();
  for (const relation of relations) {
    const seen = asSeenFrom(relation, me);
    groups.set(seen.label, [...(groups.get(seen.label) ?? []), { relation, seen }]);
  }
  return [...groups.entries()];
};


/**
 * Where a one-click relation looks for its other end: entities of the kinds the type may
 * point to (any, when it names none), inside the same animal (else the same sample) so a
 * neuron running through other slices is found, never the entity itself.
 */
export const relateTargetFilter = (
  entity: { id: string; sample?: { id: string } | null; subject?: { id: string } | null },
  type: { targets: readonly { id: string }[] },
  search?: string | null,
): EntityFilter => {
  const within = entity.subject?.id ?? entity.sample?.id;
  return {
    ...(type.targets.length > 0 ? { kinds: type.targets.map((kind) => kind.id) } : {}),
    ...(within ? { partOf: { entity: within } } : {}),
    ...(search ? { search } : {}),
    NOT: { ids: [entity.id] },
  };
};

/**
 * A relation is timeless: how two things stand to each other whenever you look ("synapses
 * onto", "littermate of"). One made out of another (cut from, stained into, extracted from)
 * happened, at a time, so it is an event with what went in and what came out, never a
 * relation. Whether a relation's label reads like such a making, to say so where one is made.
 */
const MAKING = /\b(made|derived|cut|sliced|sectioned|extracted|produced|prepared|created|generated|grown|isolated|obtained|taken|harvested|dissected|split|came|comes|originat\w*|descend\w*)\s+(from|out of|of)\b|\b(product|derivative|offspring|child|parent|progenitor|precursor|source)\s+of\b|\b(became|becomes|turned into|stained (with|by))\b/i;

export const soundsLikeMaking = (label: string | null | undefined): boolean => !!label && MAKING.test(label);
