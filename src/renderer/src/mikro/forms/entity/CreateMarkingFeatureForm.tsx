import { useDebounce } from "@uidotdev/usehooks";
import { Boxes, PackagePlus, Plus } from "lucide-react";
import { useState } from "react";

import { useDialogSubmit } from "@/core/dialogs/useDialogSubmit";
import { Button } from "@/core/ui/button";
import { Command, CommandGroup, CommandInput, CommandItem, CommandList } from "@/core/ui/command";
import { DialogBody, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { Input } from "@/core/ui/input";
import {
  type AnnotationKind,
  KindCategory,
  useAddKindFeatureMutation,
  useCategoryKindOptionsQuery,
  useEnsureEntityKindMutation,
  useGetEntitiesQuery,
  useKindFeaturesLazyQuery,
  useAddKindContainsMutation,
} from "../../api/graphql";
import { featureKeyOf, GENERAL_FEATURE, linkableOf } from "../../components/entity/features";
import type { MarkingPlace } from "../../components/entity/markingSamples";
import { markingLabel } from "../../components/entity/markingSamples";
import type { NewMarking } from "../../components/entity/MarkingSearch";
import { kindKeyOf } from "../../components/entity/mentionTargets";

/** What the new feature is marked on: a structure already in the specimen, or a new one of a kind. */
export type PickedMarking =
  | { type: "existing"; entity: string; feature: string; label: string }
  | ({ type: "new" } & NewMarking);

/** The structure the feature belongs to, as picked. */
type Of =
  | { type: "entity"; id: string; name: string; kind: { id: string; label: string } }
  | { type: "kind"; id: string; label: string }
  | { type: "newkind"; label: string };

const ofLabel = (of: Of): string =>
  of.type === "entity" ? of.name : of.type === "kind" ? `a new ${of.label}` : `a new ${of.label} (a new kind)`;

const AFTER = ["MarkableFeatures", "MarkingOptions", "MarkingSamples", "GetEntityKind", "KindFeatures", "EntityKindFeatures"];

/**
 * A feature to mark, made where it is missing: its name ("soma", "luminous dot"; left
 * empty, the whole structure), and the structure it is a feature of. That is a structure
 * already in the specimen, or a new one in it, of a kind found by name, or of a kind made
 * here. The feature is added to the kind (for shapes like this one), and a kind the
 * specimen's kind does not contain yet is added to what it contains, so it is offered in
 * every specimen of the kind from then on. Every structure made is part of the specimen.
 */
export const CreateMarkingFeatureForm = ({
  specimen,
  annotationKind,
  name: givenName = "",
  onResolve,
}: {
  /** The specimen the structure is (or goes) in, with what its kind contains. */
  specimen: MarkingPlace;
  /** The shape the feature is for: a feature made from a point takes points. */
  annotationKind: AnnotationKind | null;
  /** What was typed in the list, as the feature's name. */
  name?: string;
  onResolve?: (picked: PickedMarking) => void;
}) => {
  const [name, setName] = useState(givenName);
  const [of, setOf] = useState<Of | null>(null);
  const [typed, setTyped] = useState("");
  const search = useDebounce(typed.trim(), 200) || null;

  const inSpecimen = useGetEntitiesQuery({
    variables: {
      filters: { category: [KindCategory.Structure], withinEntities: [specimen.id], search },
      pagination: { limit: 8 },
    },
    fetchPolicy: "cache-and-network",
  });
  const kinds = useCategoryKindOptionsQuery({
    variables: { search, category: [KindCategory.Structure] },
    fetchPolicy: "cache-and-network",
  });
  const structures = (inSpecimen.data ?? inSpecimen.previousData)?.entities ?? [];
  const kindRows = (kinds.data ?? kinds.previousData)?.options ?? [];
  const exact = !!search && kindRows.some((kind) => kind.label.toLowerCase() === search.toLowerCase());

  const [ensureKind] = useEnsureEntityKindMutation();
  const [readFeatures] = useKindFeaturesLazyQuery({ fetchPolicy: "network-only" });
  const [addFeature] = useAddKindFeatureMutation({ refetchQueries: AFTER });
  const [addContains] = useAddKindContainsMutation({ refetchQueries: AFTER });

  const feature = name.trim() ? featureKeyOf(name) : null;
  const badName = !!name.trim() && !feature;
  // A new structure of a kind the specimen's kind does not hold: the kind is added to it.
  const holds = of?.type === "kind" ? specimen.contains.includes(of.id) : true;
  const addsKind = of?.type === "newkind" || (of?.type === "kind" && !holds);

  const { submit, submitting } = useDialogSubmit(
    async (): Promise<PickedMarking> => {
      if (!of) throw new Error("Which structure is it a feature of?");
      if (badName) throw new Error("Name the feature with letters or digits.");
      // The kind: the structure's, the one picked, or one made now.
      const kind =
        of.type === "entity"
          ? of.kind
          : of.type === "kind"
            ? { id: of.id, label: of.label }
            : await ensureKind({
                variables: { input: { key: kindKeyOf(of.label), label: of.label, category: KindCategory.Structure } },
              }).then(({ data }) => {
                if (!data) throw new Error("The structure kind was not made.");
                return { id: data.ensureEntityKind.id, label: data.ensureEntityKind.label };
              });
      // The feature, unless the kind has it already (or it is the whole of it, which every kind has).
      if (feature) {
        const { data } = await readFeatures({ variables: { id: kind.id } });
        const has = data?.entityKind.features.some((existing) => existing.key === feature.key);
        if (!has) {
          await addFeature({
            variables: {
              input: {
                kind: kind.id,
                feature: {
                  key: feature.key,
                  label: feature.label,
                  linkables: [linkableOf({ identifier: "@mikro/annotation", annotationKind })],
                },
              },
            },
          });
        }
      }
      // A new structure in the specimen: its kind among what the specimen's kind contains.
      if (of.type !== "entity" && !specimen.contains.includes(kind.id)) {
        await addContains({ variables: { input: { kind: specimen.kindId, contains: kind.id } } });
      }
      const featureKey = feature?.key ?? GENERAL_FEATURE;
      const featureName = feature ? (feature.label ?? feature.key) : null;
      return of.type === "entity"
        ? { type: "existing", entity: of.id, feature: featureKey, label: markingLabel(featureName, of.name) }
        : {
            type: "new",
            kind: kind.id,
            kindLabel: kind.label,
            feature: featureKey,
            featureLabel: featureName,
            label: markingLabel(featureName, `a new ${kind.label}`),
            within: specimen.id,
          };
    },
    { errorTitle: "Couldn't make the feature", onSuccess: (picked) => onResolve?.(picked) },
  );

  return (
    <>
      <DialogHeader>
        <DialogTitle>New feature</DialogTitle>
        <DialogDescription>
          What a shape marks is a feature of a structure in {specimen.name}: the soma of a neuron, a dot of a luminous dot.
        </DialogDescription>
      </DialogHeader>
      <DialogBody className="grid gap-4">
        <label className="grid gap-1.5">
          <span className="text-sm font-medium">Feature</span>
          <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="soma, nucleus, … (empty: the whole of it)" autoFocus />
          {badName && <span className="text-xs text-destructive">Use letters or digits.</span>}
        </label>
        <div className="grid gap-1.5">
          <span className="text-sm font-medium">Of</span>
          {of ? (
            <div className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm">
              <Boxes className="h-4 w-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate">{ofLabel(of)}</span>
              <Button variant="ghost" size="xs" className="h-6 px-2 text-xs" onClick={() => setOf(null)}>
                Change
              </Button>
            </div>
          ) : (
            <Command shouldFilter={false} className="h-auto rounded-md border">
              <CommandInput placeholder="A structure, or its kind…" value={typed} onValueChange={setTyped} />
              <CommandList className="max-h-56">
                {structures.length > 0 && (
                  <CommandGroup heading={`In ${specimen.name}`}>
                    {structures.map((entity) => (
                      <CommandItem
                        key={entity.id}
                        value={`entity:${entity.id}`}
                        onSelect={() => setOf({ type: "entity", id: entity.id, name: entity.name, kind: entity.kind })}
                      >
                        <Boxes className="mr-2 h-4 w-4 shrink-0" />
                        <span className="min-w-0 flex-1 truncate">{entity.name}</span>
                        <span className="shrink-0 text-xs text-muted-foreground">{entity.kind.label}</span>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                )}
                {kindRows.length > 0 && (
                  <CommandGroup heading={`A new one, in ${specimen.name}`}>
                    {kindRows.map((kind) => (
                      <CommandItem
                        key={kind.value}
                        value={`kind:${kind.value}`}
                        onSelect={() => setOf({ type: "kind", id: kind.value, label: kind.label })}
                      >
                        <Plus className="mr-2 h-4 w-4 shrink-0" />
                        <span className="truncate">A new {kind.label}</span>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                )}
                {search && !exact && (
                  <CommandGroup heading="A new kind">
                    <CommandItem value="newkind" onSelect={() => setOf({ type: "newkind", label: search })}>
                      <PackagePlus className="mr-2 h-4 w-4 shrink-0" />
                      <span className="truncate">“{search}”, a new structure kind</span>
                    </CommandItem>
                  </CommandGroup>
                )}
                {!search && structures.length === 0 && kindRows.length === 0 && (
                  <p className="px-3 py-3 text-center text-xs text-muted-foreground">
                    {inSpecimen.loading || kinds.loading ? "Looking…" : "Type the structure's kind: a neuron, a luminous dot."}
                  </p>
                )}
              </CommandList>
            </Command>
          )}
          {of && addsKind && (
            <p className="text-xs text-muted-foreground">
              {of.type === "newkind" ? `Makes the kind ${of.label}, and adds it` : `Adds ${of.label}`} to what a {specimen.kindLabel}{" "}
              contains: offered in every {specimen.kindLabel} from now on.
            </p>
          )}
        </div>
      </DialogBody>
      <DialogFooter>
        <Button onClick={() => void submit()} disabled={submitting || !of || badName}>
          {submitting ? "Making…" : "Mark it"}
        </Button>
      </DialogFooter>
    </>
  );
};
