import { useDebounce } from "@uidotdev/usehooks";
import { Plus } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import { Button } from "@/core/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/core/ui/command";
import { ErrorNote } from "@/core/ui/error-note";
import {
  type AnnotationKind,
  type KindFeaturesFragment,
  type LineageRootInput,
  type MarkingOptionsQuery,
  useMarkingOptionsQuery,
  useMarkingSamplesQuery,
  useStructureKindsQuery,
} from "../../api/graphql";
import { featureLabel, offeredFeatures } from "./features";
import { type MarkingSample, markingLabel, samplesOf, scopesOf } from "./markingSamples";

/** How far up its lineage the data looks for the sample it shows: a mask answers with its image's. */
const SAMPLES_UP = 4;
/** "New …" rows before anything is typed. */
const NEW_ROWS = 6;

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

type NewRow = { key: string; kind: KindFeaturesFragment; feature: KindFeaturesFragment["features"][number] };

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
}) => {
  const [typed, setTyped] = useState("");
  const search = useDebounce(typed.trim(), 200) || null;
  const scopes = scopesOf(sample);
  const place = scopes.find((scope) => scope.id === within) ?? scopes[0];

  const options = useMarkingOptionsQuery({
    variables: { start, within, annotationKind, search },
    fetchPolicy: "cache-and-network",
  });
  const kinds = useStructureKindsQuery({ variables: { search }, fetchPolicy: "cache-and-network" });
  const rows = options.data?.options ?? options.previousData?.options ?? [];
  const kindList = kinds.data?.entityKinds ?? kinds.previousData?.entityKinds;

  // New ones: the features of a structure kind a shape like this may be, the
  // kinds already in this sample first.
  const newRows = useMemo(() => {
    const present = new Set(rows.map((row) => row.group));
    const all = [...(kindList ?? [])].sort((a, b) => Number(present.has(b.label)) - Number(present.has(a.label)));
    const made: NewRow[] = all.flatMap((structureKind) =>
      offeredFeatures(structureKind.features, { identifier: "@mikro/annotation", annotationKind }).map((feature) => ({
        key: `${structureKind.id}:${feature.key}`,
        kind: structureKind,
        feature,
      })),
    );
    return search ? made : made.slice(0, NEW_ROWS);
  }, [rows, kindList, annotationKind, search]);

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
                  <Plus className="mr-2 h-4 w-4 shrink-0" />
                  <span className="truncate">{row.feature.general ? `A new ${row.kind.label}` : newLabel(row)}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          <CommandEmpty>{busy ? "Marking…" : options.loading || kinds.loading ? "Looking…" : `Nothing in ${place.name} fits.`}</CommandEmpty>
        </CommandList>
      </Command>
      {footer}
      <ErrorNote error={options.error ?? kinds.error} className="px-3 pb-2" />
    </div>
  );
};
