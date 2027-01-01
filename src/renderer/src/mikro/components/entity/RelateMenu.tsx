import { useDebounce } from "@uidotdev/usehooks";
import { Link2 } from "lucide-react";
import { useState } from "react";
import { MikroEntity } from "@/core/linkers";
import { reportErrorAs } from "@/core/notify";
import { Button } from "@/core/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/core/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/core/ui/popover";
import {
  type EntityRelationsQuery,
  KindCategory,
  type RelationTypeRefFragment,
  useCreateRelationMutation,
  useEntityRelationsQuery,
  useRelateTargetsQuery,
  useSetPartOfMutation,
} from "../../api/graphql";
import { eachRelations } from "./behaviours";
import { GENERAL_FEATURE } from "./features";
import { keyLabel } from "./parameterKeys";
import { groupRelations, relateTargetFilter } from "./relations";
import { TimelessNote } from "./TimelessNote";

type Entity = EntityRelationsQuery["entity"];

/** What placing a thing in another changes: its sample, and so what is offered around it. */
const AFTER_PLACED = ["EntityRelations", "GetEntity", "GetInstanceMentions", "MarkingOptions", "StructureMarks"];

/**
 * One click to relate a marked structure, timelessly (the popover says so, and offers an
 * event for a making): every relation its kind takes up ("Synapses onto"), each listing what it could point to, inside the same animal (else sample),
 * newest first. A click relates them; from the feature the shape marks, when it marks
 * one ("ais of AIS 9 synapses onto Neuron 7"). What it is related to already sits beside
 * the button, so the new relation shows where it was made. One that is part of nothing yet
 * can be put in what it is part of, once: mikro moves nothing that has its place. Nothing to
 * relate by, nothing rendered.
 */
export const RelateMenu = ({ entity, feature }: { entity: string; feature?: string | null }) => {
  const { data } = useEntityRelationsQuery({ variables: { id: entity } });
  if (!data) return null;
  const types = eachRelations(data.entity.kind);
  if (types.length === 0 && data.entity.relations.length === 0 && data.entity.partOf) return null;
  return <Relate entity={data.entity} types={types} feature={feature && feature !== GENERAL_FEATURE ? feature : null} />;
};

const Relate = ({ entity, types, feature }: { entity: Entity; types: RelationTypeRefFragment[]; feature: string | null }) => {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const search = useDebounce(typed.trim(), 200) || null;
  const [create, { loading }] = useCreateRelationMutation({ refetchQueries: ["EntityRelations"] });
  const [setPartOf, { loading: placing }] = useSetPartOfMutation({ refetchQueries: AFTER_PLACED });

  const place = (partOf: string) => {
    setOpen(false);
    setTyped("");
    setPartOf({ variables: { input: { entity: entity.id, partOf } } }).catch(reportErrorAs(`Couldn't say what ${entity.name} is part of`));
  };

  const relate = (type: RelationTypeRefFragment, target: string) => {
    setOpen(false);
    setTyped("");
    create({ variables: { input: { type: type.id, source: entity.id, target, sourceFeature: feature } } }).catch(
      reportErrorAs(`Couldn't relate ${entity.name}`),
    );
  };

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
      {groupRelations(entity.relations, entity.id).map(([label, items]) => (
        <span key={label} className="min-w-0 truncate">
          {label.toLowerCase()}{" "}
          {items.map(({ relation, seen }, index) => (
            <span key={relation.id}>
              {index > 0 && ", "}
              <MikroEntity.DetailLink object={seen.other} className="text-foreground hover:underline">
                {seen.other.name}
              </MikroEntity.DetailLink>
              {seen.theirs && ` · ${keyLabel(seen.theirs)}`}
            </span>
          ))}
        </span>
      ))}
      {(types.length > 0 || !entity.partOf) && (
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button variant="ghost" size="xs" className="h-6 gap-1 px-1.5 text-xs" disabled={loading || placing}>
              <Link2 className="h-3 w-3" /> Relate
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-72 p-0">
            <Command shouldFilter={false} className="h-auto">
              <CommandInput placeholder={`Relate ${entity.name} to…`} value={typed} onValueChange={setTyped} />
              <CommandList className="max-h-72">
                {!entity.partOf && <PartOfGroup entity={entity} search={search} onPick={place} />}
                {types.map((type) => (
                  <RelateGroup key={type.id} entity={entity} type={type} feature={feature} search={search} onPick={relate} />
                ))}
                <CommandEmpty>Nothing to relate to here.</CommandEmpty>
              </CommandList>
            </Command>
            <TimelessNote entity={entity.id} className="m-2 mt-0" />
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
};

/** What it could be part of: a specimen or a structure, the newest first. */
const PartOfGroup = ({ entity, search, onPick }: { entity: Entity; search: string | null; onPick: (target: string) => void }) => {
  const { data } = useRelateTargetsQuery({
    variables: {
      filters: {
        category: [KindCategory.Specimen, KindCategory.Structure],
        ...(search ? { search } : {}),
        // Nothing is in its own part.
        NOT: { ids: [entity.id, ...entity.parts.map(({ id }) => id)] },
      },
    },
  });
  const targets = data?.entities ?? [];
  if (targets.length === 0) return null;
  return (
    <CommandGroup heading={`${entity.name} is part of`}>
      {targets.map((target) => (
        <Target key={target.id} value={`partOf:${target.id}`} target={target} onSelect={() => onPick(target.id)} />
      ))}
    </CommandGroup>
  );
};

const Target = ({ value, target, onSelect }: { value: string; target: { name: string; kind: { label: string } }; onSelect: () => void }) => (
  <CommandItem value={value} onSelect={onSelect}>
    <span className="truncate">{target.name}</span>
    <span className="ml-auto shrink-0 text-xs text-muted-foreground">{target.kind.label}</span>
  </CommandItem>
);

/** One relation type's targets, as rows a click relates to. */
const RelateGroup = ({
  entity,
  type,
  feature,
  search,
  onPick,
}: {
  entity: Entity;
  type: RelationTypeRefFragment;
  feature: string | null;
  search: string | null;
  onPick: (type: RelationTypeRefFragment, target: string) => void;
}) => {
  const { data } = useRelateTargetsQuery({ variables: { filters: relateTargetFilter(entity, type, search) } });
  const targets = data?.entities ?? [];
  if (targets.length === 0) return null;
  const from = feature ? `${keyLabel(feature)} of ${entity.name}` : entity.name;
  return (
    <CommandGroup heading={`${from} ${type.label.toLowerCase()}`}>
      {targets.map((target) => (
        <Target key={target.id} value={`${type.id}:${target.id}`} target={target} onSelect={() => onPick(type, target.id)} />
      ))}
    </CommandGroup>
  );
};
