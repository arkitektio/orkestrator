import { useDebounce } from "@uidotdev/usehooks";
import { PackagePlus, Plus, Tag } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import { Button } from "@/core/ui/button";
import { Command, CommandGroup, CommandInput, CommandItem, CommandList } from "@/core/ui/command";
import { useHasRoles } from "@/core/connection/roles";
import { useDialog } from "@/core/dialogs/registry";
import { ErrorNote } from "@/core/ui/error-note";
import {
  type AnnotationKind,
  KindCategory,
  LineageNodeKind,
  type LineageRootInput,
  type MarkableFeaturesQuery,
  type MarkableInInput,
  type MarkingOptionsQuery,
  useAddKindFeatureMutation,
  useGetEntitiesQuery,
  useMarkableFeaturesQuery,
  useMarkingOptionsQuery,
  useMarkingSamplesQuery,
} from "../../api/graphql";
import { CURATOR_ROLES, featureKeyOf, featureLabel, linkableOf } from "./features";
import { FeatureSymbol } from "./FeatureSymbol";
import { type MarkingSample, markingLabel, samplesOf, scopesOf } from "./markingSamples";

/** How far up its lineage the data looks for the sample it shows: a mask answers with its image's. */
const SAMPLES_UP = 4;

export type MarkingOption = MarkingOptionsQuery["options"][number];

/** A structure not made yet: made with its first mark, in `within`. */
export type NewMarking = {
  kind: string;
  kindLabel: string;
  feature: string;
  /** `soma`; null for the whole of it. */
  featureLabel: string | null;
  /** `soma of a new Neuron`. */
  label: string;
  within: string;
};

/** `a point`, `an ellipse`, `a multi point`; `a shape` when any kind is asked about. */
const shapeOf = (kind: AnnotationKind | null): string => {
  if (!kind) return "a shape";
  const word = kind.toLowerCase().replace(/_/g, " ");
  return `${/^[aeiou]/.test(word) ? "an" : "a"} ${word}`;
};

type MarkableFeature = MarkableFeaturesQuery["features"][number];
type FeatureKind = NonNullable<MarkableFeature["kind"]>;
type NewRow = { key: string; kind: FeatureKind; feature: MarkableFeature };

/** Where the structure kinds are looked for: the place picked, and the data the shape is drawn on. */
const markableInOf = (start: LineageRootInput, within: string): MarkableInInput => ({
  specimen: within,
  dataset: start.kind === LineageNodeKind.Dataset ? start.id : undefined,
  collection: start.kind === LineageNodeKind.AnnotationCollection ? start.id : undefined,
});

/** What refreshes once a kind has a new feature. */
const AFTER_FEATURE = ["MarkableFeatures", "MarkingOptions", "GetEntityKind", "KindFeatures", "EntityKindFeatures"];

/**
 * What a shape (drawn, or about to be) can be marked as: the features of the STRUCTUREs
 * inside the sample the data under it measures ("soma of Neuron 7"), best first, then
 * new ones ("soma of a new Neuron"). Never a specimen, a subject, a reagent: data MEASURES
 * samples, and a shape marks what is found within them. The sample is widened to the
 * animal it is part of with the "In" row, for structures that run through serial sections;
 * several samples in one image are for the user to choose between.
 */
export const MarkingSearch = ({
  start,
  annotationKind,
  within: chosen,
  onWithin,
  onExisting,
  onNew,
  footer,
  busy,
  onLeave,
}: {
  start: LineageRootInput;
  /** The shape's kind: only features a shape like it may be are offered. Null, any. */
  annotationKind: AnnotationKind | null;
  /** The place picked, when the caller keeps it (the tool bar does, per scene). */
  within?: string | null;
  onWithin?: (id: string) => void;
  onExisting: (option: MarkingOption) => void;
  onNew: (marking: NewMarking) => void;
  footer?: ReactNode;
  busy?: boolean;
  /** Called before a dialog opens over the list (adding a structure): a popover closes. */
  onLeave?: () => void;
}) => {
  const [own, setOwn] = useState<string | null>(null);
  const picked = chosen === undefined ? own : chosen;
  const pick = (id: string) => (onWithin ? onWithin(id) : setOwn(id));

  const samplesQuery = useMarkingSamplesQuery({ variables: { start, up: SAMPLES_UP }, fetchPolicy: "cache-and-network" });
  const samples = useMemo(() => samplesOf(samplesQuery.data?.subjects ?? []), [samplesQuery.data]);
  const sample =
    samples.find((candidate) => scopesOf(candidate).some((scope) => scope.id === picked)) ?? (samples.length === 1 ? samples[0] : null);

  if (samplesQuery.error) return <ErrorNote error={samplesQuery.error} className="m-3" />;
  if (!samplesQuery.data) return <p className="p-3 text-xs text-muted-foreground">Looking…</p>;
  if (samples.length === 0)
    return (
      <p className="p-3 text-xs text-muted-foreground">
        The image under this is of no sample yet, so there is nothing to find structures in. Say what it is an image of first.
      </p>
    );
  if (!sample) return <SamplePicker samples={samples} onPick={pick} />;

  const scopes = scopesOf(sample);
  const within = scopes.some((scope) => scope.id === picked) ? picked! : sample.id;
  return (
    <MarkingList
      start={start}
      sample={sample}
      within={within}
      onWithin={pick}
      annotationKind={annotationKind}
      onExisting={onExisting}
      onNew={onNew}
      footer={footer}
      busy={busy}
      onLeave={onLeave}
    />
  );
};

/** Several samples in one image (a plate): which one is never guessed. */
const SamplePicker = ({ samples, onPick }: { samples: MarkingSample[]; onPick: (id: string) => void }) => (
  <div className="grid gap-2 p-3">
    <p className="text-xs text-muted-foreground">This image shows several samples. Which one is this in?</p>
    <div className="grid gap-1">
      {samples.map((sample) => (
        <Button key={sample.id} variant="outline" size="sm" className="justify-start" onClick={() => onPick(sample.id)}>
          {sample.name}
          <span className="ml-auto text-xs text-muted-foreground">{sample.kindLabel}</span>
        </Button>
      ))}
    </div>
  </div>
);

const MarkingList = ({
  start,
  sample,
  within,
  onWithin,
  annotationKind,
  onExisting,
  onNew,
  footer,
  busy,
  onLeave,
}: {
  start: LineageRootInput;
  sample: MarkingSample;
  within: string;
  onWithin: (id: string) => void;
  annotationKind: AnnotationKind | null;
  onExisting: (option: MarkingOption) => void;
  onNew: (marking: NewMarking) => void;
  footer?: ReactNode;
  busy?: boolean;
  onLeave?: () => void;
}) => {
  const { openDialog } = useDialog();
  const [typed, setTyped] = useState("");
  const search = useDebounce(typed.trim(), 200) || null;
  const scopes = scopesOf(sample);
  const place = scopes.find((scope) => scope.id === within) ?? scopes[0];

  const options = useMarkingOptionsQuery({
    variables: { start, within, annotationKind, search },
    fetchPolicy: "cache-and-network",
  });
  const markableIn = useMemo(() => markableInOf(start, within), [start, within]);
  // New ones: the features the structure kinds inside the place DECLARE for a shape like
  // this ("soma of a new Neuron"), as mikro answers: a feature taking anything is not offered.
  const declared = useMarkableFeaturesQuery({
    variables: { annotationKind, markableIn, search },
    fetchPolicy: "cache-and-network",
  });
  // Whether anything is said to be in the place at all. With nothing, nothing in it can be
  // marked or made more of: a structure is added to it first.
  const inPlace = useGetEntitiesQuery({
    variables: { filters: { category: [KindCategory.Structure], withinEntities: [within] }, pagination: { limit: 1 } },
    fetchPolicy: "cache-and-network",
  });
  const bare = inPlace.data?.entities.length === 0;
  const rows = options.data?.options ?? options.previousData?.options ?? [];

  const newRows = useMemo<NewRow[]>(
    () =>
      bare
        ? []
        : (declared.data ?? declared.previousData)?.features.flatMap((feature) =>
            feature.kind ? [{ key: `${feature.kind.id}:${feature.key}`, kind: feature.kind, feature }] : [],
          ) ?? [],
    [declared.data, declared.previousData, bare],
  );

  // A curator names a feature the shape can mark, on a kind already in the place: every
  // feature of those kinds says which kinds they are (and which keys they have taken).
  const curator = useHasRoles(CURATOR_ROLES);
  const present = useMarkableFeaturesQuery({ variables: { markableIn }, skip: !curator, fetchPolicy: "cache-and-network" });
  const [addKindFeature, { loading: adding }] = useAddKindFeatureMutation({ refetchQueries: AFTER_FEATURE });
  const [addError, setAddError] = useState<unknown>(null);
  const typedKey = curator && !bare ? featureKeyOf(typed) : null;
  // Only once the search found nothing: a name being looked for is not one to add.
  const nothingFound = rows.length === 0 && newRows.length === 0 && !options.loading && !declared.loading;
  const addRows = useMemo(() => {
    if (!typedKey || !nothingFound) return [];
    const kinds = new Map<string, { kind: FeatureKind; keys: Set<string> }>();
    for (const feature of present.data?.features ?? []) {
      if (!feature.kind) continue;
      const entry = kinds.get(feature.kind.id) ?? { kind: feature.kind, keys: new Set<string>() };
      entry.keys.add(feature.key);
      kinds.set(feature.kind.id, entry);
    }
    return [...kinds.values()]
      .filter(({ keys }) => !keys.has(typedKey.key))
      .map(({ kind }) => ({ kind, key: typedKey.key, label: typedKey.label }));
  }, [present.data, typedKey?.key, typedKey?.label, nothingFound]);
  const addFeature = (kind: FeatureKind, key: string, label: string | null) => {
    setAddError(null);
    addKindFeature({
      variables: {
        input: { kind: kind.id, feature: { key, label, linkables: [linkableOf({ identifier: "@mikro/annotation", annotationKind })] } },
      },
    }).catch(setAddError);
  };

  const addStructure = () => {
    onLeave?.();
    openDialog("createmikroentity", { partOf: within, category: KindCategory.Structure });
  };
  const shape = shapeOf(annotationKind);

  const newLabel = ({ kind, feature }: NewRow) => markingLabel(feature.general ? null : featureLabel(feature), `a new ${kind.label}`);

  return (
    <div className="grid">
      {scopes.length > 1 && (
        <div className="flex flex-wrap items-center gap-1 border-b px-2 py-1.5">
          <span className="mr-1 text-xs text-muted-foreground">In</span>
          {scopes.map((scope) => (
            <Button
              key={scope.id}
              variant={scope.id === within ? "secondary" : "ghost"}
              size="xs"
              className="h-6 px-2 text-xs"
              onClick={() => onWithin(scope.id)}
            >
              {scope.name}
            </Button>
          ))}
        </div>
      )}
      <Command shouldFilter={false} className="h-auto rounded-none bg-transparent">
        <CommandInput placeholder={`Which structure in ${place.name}?`} value={typed} onValueChange={setTyped} disabled={busy} />
        <CommandList className="max-h-72">
          {rows.length > 0 && (
            <CommandGroup heading={`In ${place.name}`}>
              {rows.map((option) => (
                <CommandItem key={option.value} value={option.value} disabled={option.taken || busy} onSelect={() => onExisting(option)}>
                  <span className="grid min-w-0 flex-1">
                    <span className="truncate">{option.label}</span>
                    {option.description && <span className="truncate text-xs text-muted-foreground">{option.description}</span>}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {option.taken ? "taken" : option.marks > 0 ? option.marks : null}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          {newRows.length > 0 && (
            <CommandGroup heading={`New, in ${place.name}`}>
              {newRows.map((row) => (
                <CommandItem
                  key={row.key}
                  value={`new:${row.key}`}
                  disabled={busy}
                  onSelect={() =>
                    onNew({
                      kind: row.kind.id,
                      kindLabel: row.kind.label,
                      feature: row.feature.key,
                      featureLabel: row.feature.general ? null : featureLabel(row.feature),
                      label: newLabel(row),
                      within,
                    })
                  }
                >
                  {row.feature.symbol ? (
                    <span className="mr-2 size-4 shrink-0">
                      <FeatureSymbol kind={row.kind.id} feature={row.feature} className="size-full" />
                    </span>
                  ) : (
                    <Plus className="mr-2 h-4 w-4 shrink-0" />
                  )}
                  <span className="truncate">{row.feature.general ? `A new ${row.kind.label}` : newLabel(row)}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          {bare && !search && (
            <p className="px-3 pb-1 pt-3 text-xs text-muted-foreground">
              Nothing has been said to be in {place.name} yet. Add what you are marking first (a neuron, a nucleus): then its
              features are offered here.
            </p>
          )}
          {!bare && rows.length === 0 && newRows.length === 0 && !search && inPlace.data && options.data && declared.data && (
            <p className="px-3 pb-1 pt-3 text-xs text-muted-foreground">
              No structure in {place.name} has a feature {shape} can mark.{" "}
              {curator ? "Type its name (soma, nucleus) to add it to a kind here." : "A curator adds one on its kind."}
            </p>
          )}
          {addRows.length > 0 && (
            <CommandGroup heading={`Add to a kind in ${place.name}, for ${shape.replace(/^an? /, "")}s`}>
              {addRows.map(({ kind, key, label }) => (
                <CommandItem key={`add:${kind.id}`} value={`add:${kind.id}`} disabled={busy || adding} onSelect={() => addFeature(kind, key, label)}>
                  <Tag className="mr-2 h-4 w-4 shrink-0" />
                  <span className="truncate">
                    “{label ?? key}” of {kind.label}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          {inPlace.data && (
            <CommandGroup heading={bare ? undefined : "Something else"}>
              <CommandItem value="add-structure" disabled={busy} onSelect={addStructure}>
                <PackagePlus className="mr-2 h-4 w-4 shrink-0" />
                <span className="truncate">{bare ? `Add a structure to ${place.name}…` : `Another structure in ${place.name}…`}</span>
              </CommandItem>
            </CommandGroup>
          )}
          {rows.length === 0 && newRows.length === 0 && addRows.length === 0 && (busy || search || !inPlace.data) && (
            <p className="px-3 py-3 text-center text-xs text-muted-foreground">
              {busy ? "Marking…" : options.loading || declared.loading || inPlace.loading ? "Looking…" : `Nothing in ${place.name} fits.`}
            </p>
          )}
        </CommandList>
      </Command>
      {footer}
      <ErrorNote error={addError ?? options.error ?? declared.error ?? inPlace.error} className="px-3 pb-2" />
    </div>
  );
};
