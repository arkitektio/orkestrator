import { RoleGuard } from "@/core/connection/roles";
import { reportErrorAs } from "@/core/notify";
import { Button } from "@/core/ui/button";
import { ArchiveRestore, Trash2 } from "lucide-react";
import { useState } from "react";
import { type DetailEntityKindFragment, type ParameterFragment, useDeleteKindAttributeMutation, useUpdateEntityKindMutation } from "../../api/graphql";
import { declarationRows, declarationsOf } from "../../forms/entity/ParameterDeclarations";
import { Panel } from "../knowledge/parts";
import { keyLabel } from "./parameterKeys";

/** Who may delete an archived column for good: mikro's admins (lok `admin` passes too). */
export const DELETE_COLUMN_ROLES = { anyOf: ["mikro_admin"] } as const;

const REFETCH = ["GetEntityKind", "GetKindEntities", "GetEntity"];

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
 * The columns taken away from a kind: hidden, their values kept on its
 * entities. Restore declares one again (its type kept); an admin deletes one
 * for good, with every value in it.
 */
export const ArchivedColumns = ({ kind }: { kind: DetailEntityKindFragment }) => {
  const [update, { loading }] = useUpdateEntityKindMutation({ refetchQueries: REFETCH });
  if (kind.archivedAttributes.length === 0) return null;
  const restore = (spec: ParameterFragment) =>
    update({ variables: { input: { id: kind.id, attributes: declarationsOf(declarationRows([...kind.attributes, spec])) } } }).catch(
      reportErrorAs(`Couldn't restore ${keyLabel(spec.key)}`),
    );
  return (
    <Panel title="Archived columns" count={kind.archivedAttributes.length}>
      <p className="mb-2 text-xs text-muted-foreground">Taken away from {kind.label}: hidden, their values kept. Restored, a column shows them again.</p>
      <ul className="grid gap-1">
        {kind.archivedAttributes.map((spec) => (
          <li key={spec.key} className="flex items-center gap-2 text-sm">
            <span className="font-medium">{keyLabel(spec.key)}</span>
            <span className="text-muted-foreground">
              {spec.choices?.length ? spec.choices.join(" · ") : spec.type.toLowerCase()}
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
      </ul>
    </Panel>
  );
};
