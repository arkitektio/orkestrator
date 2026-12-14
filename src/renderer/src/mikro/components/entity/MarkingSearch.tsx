import { useDebounce } from "@uidotdev/usehooks";
import { ArrowUpRight, ChevronLeft, ChevronsUp, PackagePlus, Plus } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/core/ui/button";
import { Command, CommandGroup, CommandInput, CommandItem, CommandList } from "@/core/ui/command";
import { useHasRoles } from "@/core/connection/roles";
import { DialogDismissedError } from "@/core/dialogs/DialogProvider";
import { useDialog } from "@/core/dialogs/registry";
import { reportError } from "@/core/notify";
import type { PickedMarking } from "../../forms/entity/CreateMarkingFeatureForm";
import { ErrorNote } from "@/core/ui/error-note";
import {
  type AnnotationKind,
  KindCategory,
  LineageNodeKind,
  type LineageRootInput,
  type MarkableFeaturesQuery,
  type MarkableInInput,
  type MarkingOptionsQuery,
  useAddKindContainsMutation,
  useGetEntitiesQuery,
  useMarkableFeaturesQuery,
  useMarkingOptionsQuery,
  useMarkingSamplesQuery,
} from "../../api/graphql";
import { CURATOR_ROLES, featureLabel } from "./features";
import { FeatureSymbol } from "./FeatureSymbol";
import { type MarkingPlace, type MarkingSample, markingLabel, samplesOf, scopesOf } from "./markingSamples";

/** How far up its lineage the data looks for the sample it shows: a mask answers with its image's. */
const SAMPLES_UP = 4;

export type MarkingOption = MarkingOptionsQuery["options"][number];
/** What marking an existing structure needs: its id, the feature and how it reads. */
export type ExistingMarking = Pick<MarkingOption, "entity" | "feature" | "label">;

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
// `ownKind`: what that place's own kind may hold, not what the things it is part of may:
// the specimen's list stays the specimen's, and each step of "More, from …" its own.
const markableInOf = (start: LineageRootInput, within: string): MarkableInInput => ({
  specimen: within,
  ownKind: true,
  dataset: start.kind === LineageNodeKind.Dataset ? start.id : undefined,
  collection: start.kind === LineageNodeKind.AnnotationCollection ? start.id : undefined,
});

/** The Entities page, narrowed to the structures in a place (at any depth). */
export const structuresInLink = (within: string) =>
  `/mikro/entities?${new URLSearchParams({ category: KindCategory.Structure, within }).toString()}`;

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
  /** An existing structure's feature: from the list, or made in the new-feature dialog. */
  onExisting: (option: ExistingMarking) => void;
  onNew: (marking: NewMarking) => void;
  footer?: ReactNode;
  busy?: boolean;
  /** Called before a dialog opens over the list (a new feature): a popover closes. */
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

  return (
    <MarkingList
      start={start}
      sample={sample}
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

/**
 * What a shape in `sample` can be, by default only there: the structures in it and new
 * ones of the kinds its kind contains. What is found further up (the brain, the animal)
 * is one step away, under "More, from further up" (`FurtherUp`).
 */
const MarkingList = ({
  start,
  sample,
  annotationKind,
  onExisting,
  onNew,
  footer,
  busy,
  onLeave,
}: {
  start: LineageRootInput;
  sample: MarkingSample;
  annotationKind: AnnotationKind | null;
  onExisting: (option: ExistingMarking) => void;
  onNew: (marking: NewMarking) => void;
  footer?: ReactNode;
  busy?: boolean;
  onLeave?: () => void;
}) => {
  const { awaitDialog } = useDialog();
  const [typed, setTyped] = useState("");
  const search = useDebounce(typed.trim(), 200) || null;
  const [more, setMore] = useState(false);
  const within = sample.id;
  const place = sample;
  const furtherUp = scopesOf(sample).slice(1);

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

  // What this list already offers, so "further up" offers only the rest.
  const offered = useMemo(
    () => ({
      entities: new Set(rows.map((option) => option.entity)),
      kinds: new Set([...newRows.map((row) => row.kind.id), ...sample.contains]),
    }),
    [rows, newRows, sample.contains],
  );
  // Nothing fits (or nothing is in the place yet): a curator makes the feature, with its
  // structure, in a dialog (`createmarkingfeature`). Searched by feature and structure alike.
  const curator = useHasRoles(CURATOR_ROLES);
  const nothingFits = rows.length === 0 && newRows.length === 0 && !options.loading && !declared.loading;
  const createFeature = () => {
    onLeave?.();
    awaitDialog<PickedMarking, "createmarkingfeature">(
      "createmarkingfeature",
      { specimen: sample, annotationKind, name: typed.trim() },
      { size: "medium" },
    )
      .then((picked) => (picked.type === "existing" ? onExisting(picked) : onNew(picked)))
      .catch((error) => {
        if (!(error instanceof DialogDismissedError)) reportError(error, "Couldn't mark it");
      });
  };
  const shape = shapeOf(annotationKind);

  const newLabel = ({ kind, feature }: NewRow) => markingLabel(feature.general ? null : featureLabel(feature), `a new ${kind.label}`);

  return (
    <div className="grid">
      <div className="flex flex-wrap items-center gap-1 border-b px-2 py-1.5">
        <span className="mr-1 text-xs text-muted-foreground">In</span>
        <span className="truncate px-1 text-xs font-medium">{place.name}</span>
        {/* Every structure in the place picked, on the Entities page: Structures, contained by it. */}
        <Link
          to={structuresInLink(within)}
          onClick={onLeave}
          className="ml-auto flex shrink-0 items-center gap-0.5 rounded px-1.5 py-0.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          Show all
          <ArrowUpRight className="size-3" />
        </Link>
      </div>
      {more ? (
        <FurtherUp
          start={start}
          sample={sample}
          scopes={furtherUp}
          annotationKind={annotationKind}
          offered={offered}
          onBack={() => setMore(false)}
          onExisting={onExisting}
          onNew={onNew}
          busy={busy}
        />
      ) : (
      <Command shouldFilter={false} className="h-auto rounded-none bg-transparent">
        <CommandInput placeholder={`Which feature, of which structure in ${place.name}?`} value={typed} onValueChange={setTyped} disabled={busy} />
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
          {nothingFits && !search && inPlace.data && (
            <p className="px-3 pb-1 pt-3 text-xs text-muted-foreground">
              {bare ? `Nothing has been said to be in ${place.name} yet.` : `No feature in ${place.name} is one ${shape} can mark.`}
            </p>
          )}
          {inPlace.data && (nothingFits || furtherUp.length > 0) && (
            <CommandGroup heading={nothingFits ? undefined : "Something else"}>
              {nothingFits && (
                <CommandItem
                  value="create-feature"
                  disabled={busy || !curator}
                  onSelect={createFeature}
                  title={curator ? undefined : "A curator makes new features"}
                >
                  <PackagePlus className="mr-2 h-4 w-4 shrink-0" />
                  <span className="truncate">
                    Create new feature{search ? ` “${typed.trim()}”` : ""}…
                    {!curator && <span className="ml-1 text-xs text-muted-foreground">(curators)</span>}
                  </span>
                </CommandItem>
              )}
              {furtherUp.length > 0 && (
                <CommandItem value="further-up" disabled={busy} onSelect={() => setMore(true)}>
                  <ChevronsUp className="mr-2 h-4 w-4 shrink-0" />
                  <span className="truncate">More, from {furtherUp.map((scope) => scope.name).join(" and ")}…</span>
                </CommandItem>
              )}
            </CommandGroup>
          )}
          {rows.length === 0 && newRows.length === 0 && (busy || !nothingFits || !inPlace.data) && (
            <p className="px-3 py-3 text-center text-xs text-muted-foreground">
              {busy ? "Marking…" : "Looking…"}
            </p>
          )}
        </CommandList>
      </Command>
      )}
      {footer}
      <ErrorNote error={options.error ?? declared.error ?? inPlace.error} className="px-3 pb-2" />
    </div>
  );
};

/**
 * What is found further up the sample's tree (the brain it was cut from, the animal),
 * one step away from the list. A structure there is marked as it is: it stays where it
 * is, part of the animal (a neuron runs through many sections). A kind held there is new
 * in the sample: a curator adds it to what the sample's kind contains, so from then on it
 * is offered in every one of them, and the new one is made in the sample. Anyone else sees
 * it, and why they cannot.
 */
const FurtherUp = ({
  start,
  sample,
  scopes,
  annotationKind,
  offered,
  onBack,
  onExisting,
  onNew,
  busy,
}: {
  start: LineageRootInput;
  sample: MarkingSample;
  /** The wider places, nearest first: the sample's sample, its subject. At most two. */
  scopes: MarkingPlace[];
  annotationKind: AnnotationKind | null;
  offered: { entities: ReadonlySet<string>; kinds: ReadonlySet<string> };
  onBack: () => void;
  onExisting: (option: ExistingMarking) => void;
  onNew: (marking: NewMarking) => void;
  busy?: boolean;
}) => {
  const [typed, setTyped] = useState("");
  const search = useDebounce(typed.trim(), 200) || null;
  const curator = useHasRoles(CURATOR_ROLES);
  const [near, far] = scopes;
  // A fixed pair of asks, one per wider place: there are never more than two.
  const nearRows = useMarkingOptionsQuery({
    variables: { start, within: near?.id, annotationKind, search },
    skip: !near,
    fetchPolicy: "cache-and-network",
  });
  const farRows = useMarkingOptionsQuery({
    variables: { start, within: far?.id, annotationKind, search },
    skip: !far,
    fetchPolicy: "cache-and-network",
  });
  const nearKinds = useMarkableFeaturesQuery({
    variables: { annotationKind, markableIn: markableInOf(start, near?.id ?? ""), search },
    skip: !near,
    fetchPolicy: "cache-and-network",
  });
  const farKinds = useMarkableFeaturesQuery({
    variables: { annotationKind, markableIn: markableInOf(start, far?.id ?? ""), search },
    skip: !far,
    fetchPolicy: "cache-and-network",
  });
  const [addContains] = useAddKindContainsMutation({ refetchQueries: ["MarkingSamples", "MarkableFeatures", "GetEntityKind"] });
  const [error, setError] = useState<unknown>(null);
  const [adding, setAdding] = useState(false);

  // Each structure once, under the nearest place it is found in; none the list already has.
  const existing = useMemo(() => {
    const seen = new Set(offered.entities);
    const groups: { scope: MarkingPlace; options: MarkingOption[] }[] = [];
    for (const [scope, query] of [
      [near, nearRows],
      [far, farRows],
    ] as const) {
      if (!scope) continue;
      const options = (query.data ?? query.previousData)?.options.filter((option) => !seen.has(option.entity)) ?? [];
      options.forEach((option) => seen.add(option.entity));
      if (options.length) groups.push({ scope, options });
    }
    return groups;
  }, [near, far, nearRows.data, nearRows.previousData, farRows.data, farRows.previousData, offered.entities]);

  // Each kind's feature once; none of a kind the sample's kind already holds.
  const kinds = useMemo(() => {
    const seen = new Set<string>();
    const rows: NewRow[] = [];
    for (const query of [nearKinds, farKinds]) {
      for (const feature of (query.data ?? query.previousData)?.features ?? []) {
        if (!feature.kind || offered.kinds.has(feature.kind.id)) continue;
        const key = `${feature.kind.id}:${feature.key}`;
        if (seen.has(key)) continue;
        seen.add(key);
        rows.push({ key, kind: feature.kind, feature });
      }
    }
    return rows;
  }, [nearKinds.data, nearKinds.previousData, farKinds.data, farKinds.previousData, offered.kinds]);

  const loading = nearRows.loading || farRows.loading || nearKinds.loading || farKinds.loading;
  const labelOf = ({ kind, feature }: NewRow) =>
    markingLabel(feature.general ? null : featureLabel(feature), `a new ${kind.label}`);

  /** Adds the kind to what the sample's kind contains, then makes the new one in the sample. */
  const holdAndMake = (row: NewRow) => {
    setAdding(true);
    setError(null);
    addContains({ variables: { input: { kind: sample.kindId, contains: row.kind.id } } })
      .then(() =>
        onNew({
          kind: row.kind.id,
          kindLabel: row.kind.label,
          feature: row.feature.key,
          featureLabel: row.feature.general ? null : featureLabel(row.feature),
          label: labelOf(row),
          within: sample.id,
        }),
      )
      .catch(setError)
      .finally(() => setAdding(false));
  };

  return (
    <Command shouldFilter={false} className="h-auto rounded-none bg-transparent">
      <div className="flex items-center gap-1 px-1 pt-1">
        <Button variant="ghost" size="xs" className="h-6 px-1.5 text-xs" onClick={onBack}>
          <ChevronLeft className="size-3" />
          {sample.name}
        </Button>
      </div>
      <CommandInput placeholder={`Found in ${scopes.map((scope) => scope.name).join(" or ")}…`} value={typed} onValueChange={setTyped} disabled={busy} />
      <CommandList className="max-h-72">
        {existing.map(({ scope, options }) => (
          <CommandGroup key={scope.id} heading={`In ${scope.name}`}>
            {options.map((option) => (
              <CommandItem key={option.value} value={`up:${option.value}`} disabled={option.taken || busy} onSelect={() => onExisting(option)}>
                <span className="grid min-w-0 flex-1">
                  <span className="truncate">{option.label}</span>
                  {option.description && <span className="truncate text-xs text-muted-foreground">{option.description}</span>}
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">{option.taken ? "taken" : null}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
        {kinds.length > 0 && (
          <CommandGroup heading={`New in ${sample.name}`}>
            {kinds.map((row) => (
              <CommandItem
                key={row.key}
                value={`hold:${row.key}`}
                disabled={!curator || busy || adding}
                onSelect={() => holdAndMake(row)}
                title={curator ? undefined : `A curator adds ${row.kind.label} to what a ${sample.kindLabel} contains`}
              >
                <Plus className="mr-2 h-4 w-4 shrink-0" />
                <span className="grid min-w-0 flex-1">
                  <span className="truncate">{row.feature.general ? `A new ${row.kind.label}` : labelOf(row)}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {curator
                      ? `adds ${row.kind.label} to what a ${sample.kindLabel} contains`
                      : `a curator adds ${row.kind.label} to what a ${sample.kindLabel} contains`}
                  </span>
                </span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        {existing.length === 0 && kinds.length === 0 && (
          <p className="px-3 py-3 text-center text-xs text-muted-foreground">
            {loading ? "Looking…" : `Nothing else in ${scopes.map((scope) => scope.name).join(" or ")} fits.`}
          </p>
        )}
      </CommandList>
      <ErrorNote error={error} className="px-3 pb-2" />
    </Command>
  );
};
