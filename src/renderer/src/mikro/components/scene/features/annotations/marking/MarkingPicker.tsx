import { useDebounce } from "@uidotdev/usehooks";
import { Plus, Tag, TriangleAlert, X } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/core/ui/button";
import { Checkbox } from "@/core/ui/checkbox";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/core/ui/command";
import { ErrorNote } from "@/core/ui/error-note";
import { Popover, PopoverContent, PopoverTrigger } from "@/core/ui/popover";
import { cn } from "@/core/util/utils";
import {
  type KindFeaturesFragment,
  LineageNodeKind,
  type MarkingOptionsQuery,
  useMarkingOptionsQuery,
  useMarkingSamplesQuery,
  useStructureKindsQuery,
} from "@/mikro/api/graphql";
import { featureLabel, offeredFeatures } from "@/mikro/components/entity/features";
import { BarTooltip } from "../../../platform/layerui/BarTooltip";
import { useSceneStore } from "../../../platform/stores/sceneStore";
import { useViewerStore } from "../../../platform/stores/viewerStore";
import { pairLayerId } from "../hover/annotationActionTarget";
import { useRoiDrawingStore } from "../roiDrawingStore";
import {
  annotationKindOfTool,
  type MarkingPlace,
  type MarkingSample,
  type MarkingTarget,
  markingLabel,
  marksDrawn,
  samplesOf,
  scopesOf,
} from "./markingTarget";

/** How far up its lineage the data looks for the sample it shows: a mask answers with its image's. */
const SAMPLES_UP = 4;
/** "New …" rows before anything is typed. */
const NEW_ROWS = 6;

/** The dataset under the scene's data layer: what the scene is an image of. */
const useDataDataset = (): string | null => {
  const dataLayerId = useViewerStore((s) => s.dataLayerId);
  return useSceneStore((s) => {
    const id = pairLayerId(null, dataLayerId, s.layers);
    return s.layers.find((layer) => layer.id === id)?.lens.dataset.id ?? null;
  });
};

/**
 * The annotate tools' marking target, in the tool bar: what every shape drawn
 * is said to be, a feature of a STRUCTURE inside the sample the scene's data
 * measures ("soma of Neuron 7"), or of one made by the first shape ("soma of a
 * new Neuron"). Nothing shows when the data is of no sample: there is nothing
 * to find structures in.
 */
export const MarkingPicker = () => {
  const dataset = useDataDataset();
  return dataset ? <MarkingPickerFor dataset={dataset} /> : null;
};

const MarkingPickerFor = ({ dataset }: { dataset: string }) => {
  const start = useMemo(() => ({ kind: LineageNodeKind.Dataset, id: dataset }), [dataset]);
  const { data } = useMarkingSamplesQuery({ variables: { start, up: SAMPLES_UP }, fetchPolicy: "cache-and-network" });
  const samples = useMemo(() => samplesOf(data?.subjects ?? []), [data]);

  const target = useRoiDrawingStore((s) => s.markingTarget);
  const setTarget = useRoiDrawingStore((s) => s.setMarkingTarget);
  const chosen = useRoiDrawingStore((s) => s.markingWithin);
  const setChosen = useRoiDrawingStore((s) => s.setMarkingWithin);
  const tool = useRoiDrawingStore((s) => s.activeTool);
  const [open, setOpen] = useState(false);

  if (samples.length === 0) return null;

  const kind = annotationKindOfTool(tool);
  // The place picked, while it is still one of this data's; else the sample, when there is one.
  const sample = samples.find((candidate) => scopesOf(candidate).some((scope) => scope.id === chosen)) ?? (samples.length === 1 ? samples[0] : null);
  const within = sample && chosen && scopesOf(sample).some((scope) => scope.id === chosen) ? chosen : (sample?.id ?? null);
  const idle = !!target && !!kind && !marksDrawn(target, kind);

  const choose = (place: string) => {
    setChosen(place);
    // New ones go where the list is: the target follows the place.
    if (target?.type === "new") setTarget({ ...target, within: place });
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <div className="flex items-center">
        <BarTooltip
          label={
            !target
              ? "Mark what you draw: say which structure each shape is"
              : idle
                ? `Picked for a ${target.offeredFor?.toLowerCase()}: shapes of this tool are drawn, not marked`
                : `Each shape is marked as ${target.label}`
          }
        >
          <PopoverTrigger asChild>
            <Button
              variant={target && !idle ? "default" : "outline"}
              size="xs"
              className={cn("h-7 gap-1.5", target ? "max-w-52 px-2" : "w-8 bg-background p-0", idle && "border-warning/60 text-warning")}
            >
              {idle ? <TriangleAlert className="h-3.5 w-3.5 shrink-0" /> : <Tag className="h-3.5 w-3.5 shrink-0" />}
              {target && <span className="truncate text-xs">{target.label}</span>}
            </Button>
          </PopoverTrigger>
        </BarTooltip>
        {target && (
          <BarTooltip label="Stop marking">
            <Button variant="ghost" size="xs" className="ml-0.5 h-7 w-6 p-0" aria-label="Stop marking" onClick={() => setTarget(null)}>
              <X className="h-3.5 w-3.5" />
            </Button>
          </BarTooltip>
        )}
      </div>
      <PopoverContent
        side="top"
        align="end"
        sideOffset={8}
        className="w-80 gap-0 p-0"
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        {sample && within ? (
          <MarkingList
            start={start}
            sample={sample}
            within={within}
            onWithin={choose}
            kind={kind}
            target={target}
            onPick={(picked) => {
              setTarget(picked);
              setOpen(false);
            }}
            onEvery={(every) => target?.type === "new" && setTarget({ ...target, every })}
          />
        ) : (
          <SamplePicker samples={samples} onPick={choose} />
        )}
      </PopoverContent>
    </Popover>
  );
};

/** Several samples in one image (a plate): which one is never guessed. */
const SamplePicker = ({ samples, onPick }: { samples: MarkingSample[]; onPick: (id: string) => void }) => (
  <div className="grid gap-2 p-3">
    <p className="text-xs text-muted-foreground">This image shows several samples. Which one are you marking in?</p>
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

type Option = MarkingOptionsQuery["options"][number];
type NewRow = { key: string; kind: KindFeaturesFragment; feature: KindFeaturesFragment["features"][number] };

const MarkingList = ({
  start,
  sample,
  within,
  onWithin,
  kind,
  target,
  onPick,
  onEvery,
}: {
  start: { kind: LineageNodeKind; id: string };
  sample: MarkingSample;
  within: string;
  onWithin: (id: string) => void;
  kind: ReturnType<typeof annotationKindOfTool>;
  target: MarkingTarget | null;
  onPick: (target: MarkingTarget) => void;
  onEvery: (every: boolean) => void;
}) => {
  const [typed, setTyped] = useState("");
  const [every, setEvery] = useState(target?.type === "new" ? target.every : false);
  const search = useDebounce(typed.trim(), 200) || null;
  const scopes = scopesOf(sample);
  const place = scopes.find((scope) => scope.id === within) ?? scopes[0];

  const options = useMarkingOptionsQuery({
    variables: { start, within, annotationKind: kind, search },
    fetchPolicy: "cache-and-network",
  });
  const kinds = useStructureKindsQuery({ variables: { search }, fetchPolicy: "cache-and-network" });
  const rows = options.data?.options ?? options.previousData?.options ?? [];

  // New ones: the features of a structure kind this tool's shapes may be, the
  // kinds already in this sample first.
  const newRows = useMemo(() => {
    const present = new Set(rows.map((row) => row.group));
    const all = [...(kinds.data?.entityKinds ?? kinds.previousData?.entityKinds ?? [])].sort(
      (a, b) => Number(present.has(b.label)) - Number(present.has(a.label)),
    );
    const made: NewRow[] = all.flatMap((structureKind) =>
      offeredFeatures(structureKind.features, { identifier: "@mikro/annotation", annotationKind: kind }).map((feature) => ({
        key: `${structureKind.id}:${feature.key}`,
        kind: structureKind,
        feature,
      })),
    );
    return search ? made : made.slice(0, NEW_ROWS);
  }, [rows, kinds.data, kinds.previousData, kind, search]);

  const pickExisting = (option: Option) =>
    onPick({ type: "existing", entity: option.entity, feature: option.feature, label: option.label, offeredFor: kind });

  const pickNew = ({ kind: structureKind, feature }: NewRow) => {
    const named = feature.general ? null : featureLabel(feature);
    onPick({
      type: "new",
      kind: structureKind.id,
      kindLabel: structureKind.label,
      feature: feature.key,
      featureLabel: named,
      label: markingLabel(named, `a new ${structureKind.label}`),
      within,
      every,
      offeredFor: kind,
    });
  };

  return (
    <div className="grid">
      {scopes.length > 1 && (
        <div className="flex flex-wrap items-center gap-1 border-b px-2 py-1.5">
          <span className="mr-1 text-xs text-muted-foreground">In</span>
          {scopes.map((scope: MarkingPlace) => (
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
        <CommandInput placeholder={`Which structure in ${place.name}?`} value={typed} onValueChange={setTyped} />
        <CommandList className="max-h-72">
          {rows.length > 0 && (
            <CommandGroup heading={`In ${place.name}`}>
              {rows.map((option) => (
                <CommandItem key={option.value} value={option.value} disabled={option.taken} onSelect={() => pickExisting(option)}>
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
                <CommandItem key={row.key} value={`new:${row.key}`} onSelect={() => pickNew(row)}>
                  <Plus className="mr-2 h-4 w-4 shrink-0" />
                  <span className="truncate">
                    {row.feature.general ? `A new ${row.kind.label}` : markingLabel(featureLabel(row.feature), `a new ${row.kind.label}`)}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          <CommandEmpty>{options.loading || kinds.loading ? "Looking…" : `Nothing in ${place.name} fits.`}</CommandEmpty>
        </CommandList>
      </Command>
      <label className="flex items-center gap-2 border-t px-3 py-2 text-xs text-muted-foreground">
        <Checkbox
          checked={every}
          onCheckedChange={(checked) => {
            setEvery(checked === true);
            onEvery(checked === true);
          }}
        />
        A new one for every shape (counting), not one for all
      </label>
      <ErrorNote error={options.error ?? kinds.error} className="px-3 pb-2" />
    </div>
  );
};
