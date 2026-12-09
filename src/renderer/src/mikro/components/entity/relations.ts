import { type ListRelationFragment } from "../../api/graphql";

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

