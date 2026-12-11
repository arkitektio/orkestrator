import { RoleGuard } from "@/core/connection/roles";
import { reportErrorAs } from "@/core/notify";
import { Button } from "@/core/ui/button";
import { ArchiveRestore, Trash2 } from "lucide-react";
import { useState } from "react";
import { BehaviourType, type DetailEntityKindFragment, type ParameterFragment, useDeleteKindAttributeMutation, useDeleteKindRelationsMutation, useUpdateEntityKindMutation } from "../../api/graphql";
import { withBehaviour } from "./behaviours";
import { declarationRows, declarationsOf } from "../../forms/entity/ParameterDeclarations";
import { Panel } from "../knowledge/parts";
import { columnLabel, keyLabel } from "./parameterKeys";

/** Who may delete an archived column for good: mikro's admins (lok `admin` passes too). */
export const DELETE_COLUMN_ROLES = { anyOf: ["mikro_admin"] } as const;

const REFETCH = ["GetEntityKind", "GetKindEntities", "GetEntity", "EntityRelations"];

type ArchivedRelation = DetailEntityKindFragment["archivedRelations"][number];

/** Delete a kind's archived relations of a type for good, asked twice. */
const DeleteRelations = ({ kind, archived }: { kind: DetailEntityKindFragment; archived: ArchivedRelation }) => {
  const [asking, setAsking] = useState(false);
  const [remove, { loading }] = useDeleteKindRelationsMutation({ refetchQueries: REFETCH });
  return (
    <Button
      variant={asking ? "destructive" : "ghost"}
      size="sm"
      className="h-7 text-xs"
      disabled={loading}
      onBlur={() => setAsking(false)}
      onClick={() => {
        if (!asking) return setAsking(true);
        remove({ variables: { kind: kind.id, type: archived.type.id } }).catch(reportErrorAs(`Couldn't delete the ${archived.type.label} relations`));
      }}
    >
      <Trash2 className="mr-1 h-3 w-3" />
      {asking ? `Delete all ${archived.count}` : "Delete"}
    </Button>
  );
};

/** Delete for good, asked twice: the first click says what goes. */
const DeleteColumn = ({ kind, spec }: { kind: DetailEntityKindFragment; spec: ParameterFragment }) => {
  const [asking, setAsking] = useState(false);
  const [remove, { loading }] = useDeleteKindAttributeMutation({ refetchQueries: REFETCH });
  return (
    <Button
      variant={asking ? "destructive" : "ghost"}
      size="sm"
      className="h-7 text-xs"
      disabled={loading}
      onBlur={() => setAsking(false)}
      onClick={() => {
        if (!asking) return setAsking(true);
        remove({ variables: { kind: kind.id, key: spec.key } }).catch(reportErrorAs(`Couldn't delete ${keyLabel(spec.key)}`));
      }}
    >
      <Trash2 className="mr-1 h-3 w-3" />
      {asking ? `Delete it and every ${kind.label}'s value` : "Delete"}
    </Button>
  );
};

/**
 * The columns and relations taken away from a kind: hidden, their values kept
 * on its entities. Restore declares a column again (its type kept) or takes the
 * relation up again; an admin deletes one for good, with every value in it.
 */
export const ArchivedColumns = ({ kind }: { kind: DetailEntityKindFragment }) => {
  const [update, { loading }] = useUpdateEntityKindMutation({ refetchQueries: REFETCH });
  if (kind.archivedAttributes.length === 0 && kind.archivedRelations.length === 0) return null;
  const restoreRelations = (archived: ArchivedRelation) =>
    update({
      variables: {
        input: { id: kind.id, behaviours: withBehaviour(kind, { each: { type: BehaviourType.Relates, relation: archived.type.id } }) },
      },
    }).catch(reportErrorAs(`Couldn't restore ${archived.type.label}`));
  const restore = (spec: ParameterFragment) =>
    update({ variables: { input: { id: kind.id, attributes: declarationsOf(declarationRows([...kind.attributes, spec])) } } }).catch(
      reportErrorAs(`Couldn't restore ${keyLabel(spec.key)}`),
    );
  return (
    <Panel title="Archived" count={kind.archivedAttributes.length + kind.archivedRelations.length}>
      <p className="mb-2 text-xs text-muted-foreground">
        Columns and relations taken away from {kind.label}: hidden, their values kept. Restored, they show again.
      </p>
      <ul className="grid gap-1">
        {kind.archivedAttributes.map((spec) => (
          <li key={spec.key} className="flex items-center gap-2 text-sm">
            <span className="font-medium">{columnLabel(spec)}</span>
            <span className="text-muted-foreground">
              {spec.choices?.length ? spec.choices.map((c) => c.label?.trim() || c.value).join(" · ") : spec.type.toLowerCase()}
              {spec.unit && ` (${spec.unit})`}
            </span>
            <span className="ml-auto flex gap-1">
              <Button variant="ghost" size="sm" className="h-7 text-xs" disabled={loading} onClick={() => void restore(spec)}>
                <ArchiveRestore className="mr-1 h-3 w-3" /> Restore
              </Button>
              <RoleGuard require={DELETE_COLUMN_ROLES}>
                <DeleteColumn kind={kind} spec={spec} />
              </RoleGuard>
            </span>
          </li>
        ))}
        {kind.archivedRelations.map((archived) => (
          <li key={archived.type.id} className="flex items-center gap-2 text-sm">
            <span className="font-medium">{archived.type.label}</span>
            <span className="text-muted-foreground">
              {archived.count} relation{archived.count === 1 ? "" : "s"}
            </span>
            <span className="ml-auto flex gap-1">
              <Button variant="ghost" size="sm" className="h-7 text-xs" disabled={loading} onClick={() => void restoreRelations(archived)}>
                <ArchiveRestore className="mr-1 h-3 w-3" /> Restore
              </Button>
              <RoleGuard require={DELETE_COLUMN_ROLES}>
                <DeleteRelations kind={kind} archived={archived} />
              </RoleGuard>
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
};
