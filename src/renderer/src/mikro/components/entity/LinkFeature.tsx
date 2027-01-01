import { useHasRoles } from "@/core/connection/roles";
import { cn } from "@/core/util/utils";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/core/ui/command";
import { ErrorNote } from "@/core/ui/error-note";
import { useMikro } from "@/mikro/api/funcs";
import { useDebounce } from "@uidotdev/usehooks";
import { Plus, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  type CreateInstanceMentionInput,
  InstanceVerb,
  KindCategory,
  LineageNodeKind,
  useAddKindFeatureMutation,
  useAnnotationShapeKindQuery,
  useCreateInstanceMentionMutation,
  useFeatureOptionsLazyQuery,
  useKindFeaturesQuery,
  useKindOptionsForLazyQuery,
  useNextThingNameQuery,
  useThingOptionsLazyQuery,
} from "../../api/graphql";
import { CURATOR_ROLES, featureKeyOf, featureLabel, GENERAL_FEATURE, linkableOf, offeredFeatures, type Place, placeOf } from "./features";
import { KindTile } from "./kindIcons";
import type { EventTime } from "../protocol/eventTime";
import { MarkingSearch } from "./MarkingSearch";
import { instanceVerbOf, type MentionTarget, resolveSource } from "./mentionTargets";
import { useKindPicker } from "./pickers";
import { type RecentSample, RecentSampleLine, RecentSampleList, useRecentSamples } from "./RecentSamples";
import { RecordedTime } from "./RecordedTime";

type Picked = { id: string; label: string };
/**
 * A thing not made yet: it is made with its first mention, in one transaction, so a refused
 * link leaves no thing behind.
 */
const NEW = "+new";
/** What a link made: the thing it now names, as the dialog's next step says it. */
export type Linked = { id: string; name: string };
export type Link = (entity: string, feature: string, kind: string, name?: string) => Promise<Linked>;
type Row = { value: string; label: string; description?: string | null };
type Match = Row & { entity: string; feature: string };

/**
 * What a link changes, wherever it is shown. DataSubjects: the knowledge sidebar;
 * ChannelLabelling reads the sample; SuggestedAtlases follows the sample's species;
 * GetEvents: data in no measurement yet gets one, over the time it was recorded in.
 */
const AFTER_LINK = ["GetInstanceMentions", "GetEntity", "GetEntities", "DataSubjects", "ChannelLabelling", "MarkingOptions", "SuggestedAtlases", "StructureMarks", "GetEvents"];

/**
 * Say what this data or shape is, in place. A shape MARKS a feature of a STRUCTURE inside
 * the sample the image under it measures ("soma of Neuron 7", or of a new one): never a
 * specimen, a subject or a reagent (`MarkingSearch`). Data is ABOUT what it measures, found
 * one step at a time (`DrillSearch`).
 */
export const LinkFeature = ({
  target,
  onLinked,
  expanded,
}: {
  target: MentionTarget;
  onLinked?: (linked: Linked) => void;
  /** Data: the list stays open, as in a dialog, rather than unfolding under the focused search. */
  expanded?: boolean;
}) =>
  target.kind === "annotation" ? (
    // The shape itself: mikro finds its sample through the images it OVERLAPS.
    <MarkShape id={target.id} onLinked={onLinked} />
  ) : (
    <LinkData target={target} onLinked={onLinked} expanded={expanded} />
  );

/** A shape: which structure of its sample it is. */
const MarkShape = ({ id, onLinked }: { id: string; onLinked?: (linked: Linked) => void }) => {
  const { data: shape, error: shapeError } = useAnnotationShapeKindQuery({ variables: { id } });
  const [mention] = useCreateInstanceMentionMutation({ refetchQueries: AFTER_LINK });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const start = useMemo(() => ({ kind: LineageNodeKind.Annotation, id }), [id]);

  const mark = (input: Omit<CreateInstanceMentionInput, "verb" | "source">) => {
    setBusy(true);
    setError(null);
    // `place`: a structure part of nothing yet is placed in the sample the shape's data measures.
    mention({ variables: { input: { ...input, verb: InstanceVerb.Marks, source: { annotation: id }, place: true } } })
      .then(({ data }) => {
        if (data) onLinked?.(data.createInstanceMention.entity);
      })
      .catch(setError)
      .finally(() => setBusy(false));
  };

  return (
    <div className="grid gap-1">
      <div className="rounded-md border">
        {shape ? (
          <MarkingSearch
            start={start}
            annotationKind={shape.annotation.kind}
            busy={busy}
            onExisting={(option) => mark({ entity: option.entity, feature: option.feature })}
            onNew={(marking) => mark({ feature: marking.feature, newEntity: { kind: marking.kind, partOf: marking.within } })}
          />
        ) : (
          <ErrorNote error={shapeError} className="m-3" />
        )}
      </div>
      <ErrorNote error={error} />
    </div>
  );
};

/**
 * Data: what it is about, one step at a time: what kind (a Sample), which one (Sample 12,
 * or a new one), and, when its kind has parts this data may be about, which part. Each step
 * is ranked: what it is now, what was linked lately from places like it, what was made around
 * the acquisition. Typed at the start, the search also finds a feature of a thing outright
 * ("sample 12 cortex").
 */
const LinkData = ({
  target,
  onLinked,
  expanded,
}: {
  target: MentionTarget;
  onLinked?: (linked: Linked) => void;
  expanded?: boolean;
}) => {
  const curator = useHasRoles(CURATOR_ROLES);
  const place = placeOf(target);
  // When it was taken, said here where the recording does not.
  const [taken, setTaken] = useState<EventTime>({});
  const link = useLinkData(
    target,
    (linked) => {
      // The measurement it is in now has the time.
      setTaken({});
      onLinked?.(linked);
    },
    taken,
  );
  const recent = useRecentSamples(target);
  return (
    <div className="grid gap-2">
      <RecordedTime target={target} taken={taken} onTaken={setTaken} />
      <DrillSearch place={place} id={target.id} link={link} curator={curator} recent={recent} expanded={expanded} />
    </div>
  );
};

/**
 * Link this data to a feature of a thing (`NEW`: a thing made with the link), through the
 * anchor its container speaks with; what it now names goes to `onLinked`. `taken`: when the
 * data was taken, for data whose recording does not say.
 */
export const useLinkData = (target: MentionTarget, onLinked?: (linked: Linked) => void, taken?: EventTime): Link => {
  const client = useMikro();
  const verb = instanceVerbOf(target);
  const [mention] = useCreateInstanceMentionMutation({ refetchQueries: AFTER_LINK });
  return async (entity, feature, kind, name) => {
    const source = await resolveSource(client, target);
    const input: CreateInstanceMentionInput = {
      verb,
      source,
      feature,
      ...(entity === NEW ? { newEntity: { kind, name } } : { entity }),
      ...(taken?.start ? { start: taken.start.toISOString(), end: taken.end?.toISOString() } : {}),
    };
    const { data } = await mention({ variables: { input } });
    if (!data) throw new Error("The link wasn't made");
    const linked = data.createInstanceMention.entity;
    onLinked?.(linked);
    return linked;
  };
};

const DrillSearch = ({
  place,
  id,
  link,
  curator,
  recent = [],
  expanded = false,
}: {
  place: Place;
  id: string;
  link: Link;
  curator: boolean;
  /**
   * Things to pick without typing, linked whole: at the top of the open list, and under the
   * search while it is folded.
   */
  recent?: readonly RecentSample[];
  expanded?: boolean;
}) => {
  const [kind, setKind] = useState<Picked | null>(null);
  const [thing, setThing] = useState<Picked | null>(null);
  const [typed, setTyped] = useState("");
  const [focused, setFocused] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [linking, setLinking] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const query = useDebounce(typed.trim(), 200);
  const name = typed.trim();
  const open = expanded || focused || !!typed || !!kind;

  const [kindRows, setKindRows] = useState<Row[]>([]);
  const [thingRows, setThingRows] = useState<Row[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [searchKinds] = useKindOptionsForLazyQuery({ fetchPolicy: "network-only" });
  const [searchThings] = useThingOptionsLazyQuery({ fetchPolicy: "network-only" });
  const [searchMatches] = useFeatureOptionsLazyQuery({ fetchPolicy: "network-only" });
  const { data: kindFeatures } = useKindFeaturesQuery({ variables: { id: kind?.id ?? "" }, skip: !kind });
  const { data: next } = useNextThingNameQuery({ variables: { kind: kind?.id ?? "" }, skip: !kind, fetchPolicy: "network-only" });
  const kinds = useKindPicker(KindCategory.Structure);
  const [addFeature] = useAddKindFeatureMutation({ refetchQueries: ["GetEntityKind", "EntityKindFeatures", "KindFeatures"] });

  const parts = useMemo(() => offeredFeatures(kindFeatures?.entityKind.features ?? [], place), [kindFeatures, place.identifier, place.annotationKind]);

  // Each step asks for its own rows, as typed.
  useEffect(() => {
    if (!open || thing) return;
    let current = true;
    const search = query || undefined;
    const asked = kind
      ? searchThings({ variables: { identifier: place.identifier, id, kind: kind.id, search } }).then(({ data, error }) => {
          if (error) throw error;
          if (current) setThingRows(data?.options ?? []);
        })
      : Promise.all([
          searchKinds({ variables: { identifier: place.identifier, id, search } }).then(({ data, error }) => {
            if (error) throw error;
            if (current) setKindRows(data?.options ?? []);
          }),
          search
            ? searchMatches({ variables: { identifier: place.identifier, id, search } }).then(({ data, error }) => {
                if (error) throw error;
                if (current) setMatches((data?.options ?? []).slice(0, 5));
              })
            : Promise.resolve(current && setMatches([])),
        ]);
    asked.catch((e) => current && setError(e));
    return () => {
      current = false;
    };
  }, [open, query, kind, thing, place.identifier, id, searchKinds, searchThings, searchMatches]);

  const step = (next: () => void) => {
    next();
    setTyped("");
    setError(null);
    input.current?.focus();
  };
  const reset = () => step(() => (setKind(null), setThing(null)));
  const run = (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    work()
      .catch(setError)
      .finally(() => setBusy(false));
  };
  const finish = (entity: string, feature: string, name?: string) =>
    link(entity, feature, kind?.id ?? "", name).then(() => {
      reset();
      setFocused(false);
    });
  /** A recent sample, linked whole. */
  const pickRecent = (sample: RecentSample) => {
    setLinking(sample.id);
    run(() =>
      link(sample.id, GENERAL_FEATURE, sample.kind.id, sample.name)
        .then(() => {
          reset();
          setFocused(false);
        })
        .finally(() => setLinking(null)),
    );
  };

  /** A thing picked or made: linked whole at once when its kind has no part this place fits. */
  const pickThing = async (picked: Picked) => {
    const loaded = kindFeatures !== undefined;
    if (loaded && parts.every((feature) => feature.key === GENERAL_FEATURE)) {
      await finish(picked.id, GENERAL_FEATURE, picked.label);
      return;
    }
    step(() => setThing(picked));
  };

  const back = () => step(() => (thing ? setThing(null) : setKind(null)));
  const suggested = next?.nextThingName;
  const thingName = name || suggested;
  const shownParts = parts.filter((feature) => !name || `${feature.key} ${featureLabel(feature)}`.toLowerCase().includes(name.toLowerCase()));

  return (
    <div className="grid gap-1">
      <Command shouldFilter={false} className={cn("h-auto rounded-lg border", !open && "border-transparent bg-transparent p-0")}>
        {(kind || thing) && (
          <div className="flex flex-wrap items-center gap-1 px-2 pt-2">
            {[kind, thing].filter((chip): chip is Picked => !!chip).map((chip, index) => (
              <span key={chip.id + index} className="flex items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-xs">
                {chip.label}
                <button
                  type="button"
                  aria-label={`Not ${chip.label}`}
                  onClick={() => step(() => (index === 0 ? (setKind(null), setThing(null)) : setThing(null)))}
                >
                  <X className="h-3 w-3 text-muted-foreground" />
                </button>
              </span>
            ))}
          </div>
        )}
        <CommandInput
          ref={input}
          placeholder={thing ? `Which part of ${thing.label}?` : kind ? `Which ${kind.label}?` : "What is it? A kind, or a thing by name…"}
          value={typed}
          onValueChange={setTyped}
          onFocus={() => setFocused(true)}
          // Let a click on a row land before the list folds away.
          onBlur={() => setTimeout(() => setFocused(false), 150)}
          onKeyDown={(event) => {
            if (event.key === "Backspace" && !typed && (kind || thing)) {
              event.preventDefault();
              back();
            }
            if (event.key === "Escape" && (typed || kind)) {
              event.preventDefault();
              reset();
            }
          }}
          disabled={busy}
        />
        {open && (
          <CommandList className={expanded ? "max-h-96" : "max-h-72"}>
            {!thing && !kind && (
              <>
                {!name && recent.length > 0 && (
                  <CommandGroup heading="Recent samples">
                    {recent.map((sample) => (
                      <CommandItem key={`recent:${sample.id}`} value={`recent:${sample.id}`} onSelect={() => pickRecent(sample)}>
                        <RecentSampleLine sample={sample} linking={linking === sample.id} />
                      </CommandItem>
                    ))}
                  </CommandGroup>
                )}
                {matches.length > 0 && (
                  <CommandGroup heading="Features">
                    {matches.map((match) => (
                      <Option key={`match:${match.value}`} row={match} onSelect={() => run(() => finish(match.entity, match.feature))} />
                    ))}
                  </CommandGroup>
                )}
                <CommandGroup heading="Kinds">
                  {kindRows.map((row) => (
                    <Option key={`kind:${row.value}`} row={row} tile={row.label} onSelect={() => step(() => setKind({ id: row.value, label: row.label }))} />
                  ))}
                  {name.length > 1 && !kindRows.some((row) => row.label.toLowerCase() === name.toLowerCase()) && (
                    <Create
                      label={`New kind “${name}”`}
                      onSelect={() =>
                        run(async () => {
                          const made = String(await kinds.create(name));
                          step(() => setKind({ id: made, label: name }));
                        })
                      }
                    />
                  )}
                </CommandGroup>
              </>
            )}
            {kind && !thing && (
              <CommandGroup>
                {thingRows.map((row) => (
                  <Option key={`thing:${row.value}`} row={row} tile={kind.label} onSelect={() => run(() => pickThing({ id: row.value, label: row.label }))} />
                ))}
                {thingName && (
                  <Create
                    label={`New ${kind.label} “${thingName}”`}
                    onSelect={() => run(() => pickThing({ id: NEW, label: thingName }))}
                  />
                )}
              </CommandGroup>
            )}
            {kind && thing && (
              <CommandGroup>
                {shownParts.map((feature) => (
                  <Option
                    key={`part:${feature.key}`}
                    row={{
                      value: feature.key,
                      label: feature.key === GENERAL_FEATURE ? `The whole ${thing.label}` : featureLabel(feature),
                      description: feature.key === GENERAL_FEATURE ? null : feature.description,
                    }}
                    onSelect={() => run(() => finish(thing.id, feature.key, thing.label))}
                  />
                ))}
                {curator && name.length > 1 && !shownParts.some((feature) => featureLabel(feature).toLowerCase() === name.toLowerCase()) && (
                  <Create
                    label={`New feature “${name}” of every ${kind.label}`}
                    onSelect={() =>
                      run(async () => {
                        const made = featureKeyOf(name);
                        if (!made) throw new Error(`Name the feature with letters: ${JSON.stringify(name)}`);
                        await addFeature({ variables: { input: { kind: kind.id, feature: { key: made.key, label: made.label, linkables: [linkableOf(place)] } } } });
                        await finish(thing.id, made.key, thing.label);
                      })
                    }
                  />
                )}
              </CommandGroup>
            )}
            <CommandEmpty>{busy ? "Linking…" : thing ? "No part fits." : kind ? `No ${kind.label} yet.` : "Nothing fits."}</CommandEmpty>
          </CommandList>
        )}
      </Command>
      <ErrorNote error={error} />
      {!open && <RecentSampleList samples={recent} busy={busy} linking={linking} onPick={pickRecent} />}
    </div>
  );
};

/** A row; `tile`, the kind it is (of) by name, puts that kind's picture before it: data measures specimens. */
const Option = ({ row, tile, onSelect }: { row: Row; tile?: string; onSelect: () => void }) => (
  <CommandItem value={row.value} onSelect={onSelect}>
    {tile && <KindTile kind={{ label: tile, category: KindCategory.Specimen }} size="sm" />}
    <span className="grid min-w-0">
      <span className="truncate">{row.label}</span>
      {row.description && <span className="truncate text-xs text-muted-foreground">{row.description}</span>}
    </span>
  </CommandItem>
);

const Create = ({ label, onSelect }: { label: string; onSelect: () => void }) => (
  <CommandItem value={`create:${label}`} onSelect={onSelect}>
    <span className="flex size-5 shrink-0 items-center justify-center">
      <Plus className="size-3.5" />
    </span>
    <span className="min-w-0 truncate">{label}</span>
  </CommandItem>
);
