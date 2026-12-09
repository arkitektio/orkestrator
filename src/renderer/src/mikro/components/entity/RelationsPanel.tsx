import { useDialog } from "@/core/dialogs/registry";
import { MikroEntity } from "@/core/linkers";
import { reportErrorAs } from "@/core/notify";
import { Button } from "@/core/ui/button";
import { Plus, X } from "lucide-react";
import { type EntityRelationsQuery, type ListRelationFragment, useDeleteRelationMutation, useEntityRelationsQuery } from "../../api/graphql";
import { Panel, PropertyGrid } from "../knowledge/parts";
import { eachRelations } from "./behaviours";
import { keyLabel } from "./parameterKeys";
import { type Seen, groupRelations } from "./relations";

const Related = ({ relation, seen }: { relation: ListRelationFragment; seen: Seen }) => {
  const [remove, { loading }] = useDeleteRelationMutation({ refetchQueries: ["EntityRelations"] });
  return (
    <span className="group inline-flex items-center gap-1">
      {seen.mine && <span className="text-muted-foreground">{keyLabel(seen.mine)} →</span>}
      <MikroEntity.DetailLink object={seen.other} className="hover:underline">
        {seen.other.name}
      </MikroEntity.DetailLink>
      {seen.theirs && <span className="text-muted-foreground">· {keyLabel(seen.theirs)}</span>}
      <Button
        variant="ghost"
        size="icon"
        className="h-5 w-5 opacity-0 group-hover:opacity-100"
        aria-label={`Take away: ${seen.label} ${seen.other.name}`}
        disabled={loading}
        onClick={() => remove({ variables: { id: relation.id } }).catch(reportErrorAs("Couldn't take the relation away"))}
      >
        <X className="h-3 w-3" />
      </Button>
    </span>
  );
};

const Relations = ({ data }: { data: EntityRelationsQuery }) => {
  const { openDialog } = useDialog();
  const entity = data.entity;
  const addable = eachRelations(entity.kind);
  if (!entity.partOf && entity.relations.length === 0 && addable.length === 0) return null;
  const rows: [string, React.ReactNode][] = [
    ...(entity.partOf
      ? [
          [
            "Part of",
            <MikroEntity.DetailLink key="partOf" object={entity.partOf} className="hover:underline">
              {entity.partOf.name}
            </MikroEntity.DetailLink>,
          ] as [string, React.ReactNode],
        ]
      : []),
    ...groupRelations(entity.relations, entity.id).map(([label, items]): [string, React.ReactNode] => [
      label,
      <span key={label} className="flex flex-wrap gap-x-3">
        {items.map(({ relation, seen }) => (
          <Related key={relation.id} relation={relation} seen={seen} />
        ))}
      </span>,
    ]),
  ];
  return (
    <Panel
      title="Relations"
      count={entity.relations.length}
      actions={
        addable.length > 0 && (
          <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => openDialog("addrelation", { entity: entity.id })}>
            <Plus className="mr-1 h-3 w-3" /> Add relation
          </Button>
        )
      }
    >
      {rows.length > 0 ? (
        <PropertyGrid columns={2} rows={rows} />
      ) : (
        <p className="text-sm text-muted-foreground">
          No relations yet: {entity.kind.label} relates by {addable.map((t) => t.label).join(", ")}.
        </p>
      )}
    </Panel>
  );
};

/**
 * What an entity is part of and how it relates to others: those from it by
 * their label, those to it by their inverse. Its kind's relation behaviours,
 * each its own, say what can be added. Nothing to show, nothing rendered.
 */
export const RelationsPanel = ({ entity }: { entity: string }) => {
  const { data } = useEntityRelationsQuery({ variables: { id: entity } });
  return data ? <Relations data={data} /> : null;
};
