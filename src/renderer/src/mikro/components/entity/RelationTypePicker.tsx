import { RoleGuard } from "@/core/connection/roles";
import { SwitchField } from "@/core/forms/SwitchField";
import { Button } from "@/core/ui/button";
import { Input } from "@/core/ui/input";
import { StringField } from "@arkitektio/bsx/ports/forms/StringField";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useWatch } from "react-hook-form";
import { KindCategory, type RelationTypeRefFragment, useRelationTypesQuery } from "../../api/graphql";
import { CURATOR_ROLES } from "./features";
import { KindListField } from "./ReagentFields";
import { soundsLikeMaking } from "./relations";
import { TimelessNote } from "./TimelessNote";

/** What a new relation type is made of, in the surrounding form: under `relationType`. */
export type NewRelationTypeValues = { label: string; inverseLabel: string; symmetric: boolean; targets: string[] };

export const blankRelationType = (): NewRelationTypeValues => ({ label: "", inverseLabel: "", symmetric: false, targets: [] });

/** How it reads from either end: "Synapses onto → Cell", or "Littermate of ↔". */
export const relationTypeText = (type: Pick<RelationTypeRefFragment, "label" | "symmetric" | "targets">) =>
  `${type.label} ${type.symmetric ? "↔" : "→"} ${type.targets.length ? type.targets.map((k) => k.label).join(", ") : "anything"}`;

/** The fields of a new relation type, at `relationType.*` of the surrounding form. Curators only. */
const NewRelationTypeFields = () => {
  const symmetric = useWatch({ name: "relationType.symmetric" }) as boolean;
  const label = useWatch({ name: "relationType.label" }) as string;
  return (
    <div className="grid gap-3 rounded-md border p-3">
      <span className="text-sm font-medium">New relation type</span>
      <StringField name="relationType.label" label="How the source relates" placeholder="Synapses onto" />
      <TimelessNote label={label} />
      <SwitchField name="relationType.symmetric" label="Reads the same both ways (Littermate of)" />
      {!symmetric && (
        <StringField name="relationType.inverseLabel" label="How the target reads it" placeholder="Receives synapses from" />
      )}
      <KindListField name="relationType.targets" label="Points to" description="The kinds it may point to; none, any." category={KindCategory.Structure} />
    </div>
  );
};

/**
 * Pick a curated relation type by name; a curator can make a new one in place
 * (its fields are the surrounding form's `relationType`).
 */
export const RelationTypePicker = ({
  value,
  onChange,
  creating,
  onCreating,
  allowCreate = true,
}: {
  value: RelationTypeRefFragment | null;
  onChange: (type: RelationTypeRefFragment | null) => void;
  creating: boolean;
  onCreating: (creating: boolean) => void;
  /** Off where the surrounding form has no `relationType` to make one in: only existing ones are picked. */
  allowCreate?: boolean;
}) => {
  const [search, setSearch] = useState("");
  const { data, loading } = useRelationTypesQuery({ variables: { search: search.trim() || undefined, pagination: { limit: 12 } } });
  const types = data?.relationTypes ?? [];
  return (
    <div className="grid gap-2">
      <span className="text-sm font-medium">How it relates</span>
      {!creating && (
        <>
          <Input className="h-8" placeholder="Search relation types: synapses, littermate…" value={search} onChange={(event) => setSearch(event.target.value)} />
          <div role="radiogroup" aria-label="Relation type" className="flex flex-wrap gap-1.5">
            {types.map((type) => (
              <Button
                key={type.id}
                type="button"
                role="radio"
                aria-checked={value?.id === type.id}
                size="sm"
                variant={value?.id === type.id ? "default" : "outline"}
                className="h-7 text-xs"
                title={type.description ?? undefined}
                onClick={() => onChange(type)}
              >
                {relationTypeText(type)}
              </Button>
            ))}
            {!loading && types.length === 0 && <span className="text-xs text-muted-foreground">No relation type matches.</span>}
          </div>
          {soundsLikeMaking(value?.label) && <TimelessNote label={value?.label} />}
        </>
      )}
      {allowCreate && <RoleGuard require={CURATOR_ROLES}>
        {creating ? (
          <>
            <NewRelationTypeFields />
            <Button type="button" variant="ghost" size="sm" className="justify-self-start text-xs" onClick={() => onCreating(false)}>
              Pick an existing one instead
            </Button>
          </>
        ) : (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="justify-self-start text-xs"
            onClick={() => {
              onChange(null);
              onCreating(true);
            }}
          >
            <Plus className="mr-1 h-3 w-3" /> New relation type
          </Button>
        )}
      </RoleGuard>}
    </div>
  );
};
