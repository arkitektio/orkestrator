import { Button } from "@/core/ui/button";
import { DateTimeRangePicker } from "@/core/ui/date-time-range-picker";
import { FilterTrigger } from "@/core/ui/filter-bar";
import { Popover, PopoverContent, PopoverTrigger } from "@/core/ui/popover";
import { parseAsIsoDateTime, useQueryState } from "@/core/util/hooks/use-search-param-state";
import {
  Archive,
  ClipboardList,
  Droplet,
  FlaskConical,
  type LucideIcon,
  Microscope,
  RotateCcw,
  Shapes,
  X,
} from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import type { ChannelInput, EntityFilter, UnderwentInput } from "../../api/graphql";
import { useUrlPick } from "../knowledge/filters";
import {
  EntityPicker,
  KindPicker,
  ProtocolPicker,
  SPECIMEN_CATEGORIES,
  StoragePicker,
  useEntityName,
  useKindOptions,
  useProtocolOptions,
  useStorageOptions,
} from "../knowledge/pickers";

/**
 * What the data is about, as `measuredArrayDatasets` and `measuredRoots` ask it: which
 * specimen it was taken of (a kind of specimen, or one of them), its history (what it underwent, what was put on it, between when), where
 * it is stored now, and what a channel shows. "The volumes of what was stained with Alexa 488
 * before Friday and is in the basement" is protocol + applied + before + stored in, under
 * the Spec pill's VOLUME.
 *
 * Only specimens are offered (a mouse, a slice), never a structure or a reagent: data
 * measuring a part of one (a cell of the slice) counts as the specimen's. Every hop is the
 * server's: what a dataset MEASURES and everything it is part of count (a cell was stained
 * because its slice was; a cell is where its slide is). `applied` asks what the applied reagent *carries*, through any chain of BEARS, so
 * "Alexa 488" finds the secondary antibody conjugated with it. The channel facts are the
 * server's stored labelling; one resting on a column you are blind to is not offered.
 *
 * State lives in the URL under its own keys (never `after`/`before`/`from`/`to`: those
 * are the lists' own ranges). Each part is left off the query when unset.
 */
export type SpecimenPicks = {
  /** The specimen's kind, or the kind of what it is part of (`withinKinds`). */
  kind: string | null;
  /** One specimen: it, or what is part of it (`withinEntities`). */
  entity: string | null;
  protocol: string | null;
  applied: string | null;
  after: Date | null;
  before: Date | null;
  storage: string | null;
  shows: string | null;
  fluorophore: string | null;
};

/**
 * The picks as server filters: `about` (an EntityFilter on what the data measures) and
 * `channel`. Each part is left off when unset, and so is `about`/`channel` as a whole --
 * either one present switches the dataset list to `measuredArrayDatasets`.
 *
 * Exported for its test: `applied` must ask what the reagent *carries*, not its kind, or
 * "Alexa 488" would find the dye vial and never the conjugated antibody.
 */
export const specimenFilters = (
  picks: SpecimenPicks,
): { about?: EntityFilter; channel?: ChannelInput } => {
  const { kind, entity, protocol, applied, after, before, storage, shows, fluorophore } = picks;
  const underwent: UnderwentInput | undefined =
    protocol || applied || after || before
      ? {
          ...(protocol ? { protocol } : {}),
          ...(applied ? { applied: { carries: applied } } : {}),
          ...(after ? { after: after.toISOString() } : {}),
          ...(before ? { before: before.toISOString() } : {}),
        }
      : undefined;
  const about: EntityFilter | undefined =
    kind || entity || underwent || storage
      ? {
          // What it is part of counts: a cell of a brain slice is from a brain slice.
          ...(kind ? { withinKinds: [kind] } : {}),
          ...(entity ? { withinEntities: [entity] } : {}),
          ...(underwent ? { underwent } : {}),
          // Deep: a freezer holds what its racks and boxes hold.
          ...(storage ? { storedIn: { storage, deep: true } } : {}),
        }
      : undefined;
  const channel: ChannelInput | undefined =
    shows || fluorophore
      ? { ...(shows ? { shows } : {}), ...(fluorophore ? { fluorophore } : {}) }
      : undefined;
  return { ...(about ? { about } : {}), ...(channel ? { channel } : {}) };
};

/** The names of what is picked, as the pickers list them; missing while a list loads. */
export type SpecimenLabels = Partial<Record<"kind" | "entity" | "protocol" | "applied" | "storage" | "shows" | "fluorophore", string>>;

export type SpecimenChipKey = "kind" | "entity" | "protocol" | "applied" | "treated" | "storage" | "shows" | "fluorophore";

/** One picked part, said as a phrase: `prefix` in quiet text, then the `name` it picked. */
export type SpecimenChip = { key: SpecimenChipKey; prefix: string; name: string };

const SHORT_DATE = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric" });

/**
 * The picks as phrases that read as one sentence about the specimen ("from a Mouse · underwent Staining ·
 * applied, carrying AF488 · treated before 16 Oct 2026 · now in Basement › Freezer B2"),
 * in the order the popover asks them. A fluorophore beside a `shows` is on the same
 * channel -- the server asks both of one channel -- so it reads "through".
 */
export const specimenChips = (
  picks: SpecimenPicks,
  labels: SpecimenLabels,
  formatDate: (date: Date) => string = (date) => SHORT_DATE.format(date),
): SpecimenChip[] => {
  const named = (key: keyof SpecimenLabels) => labels[key] ?? "…";
  const { after, before } = picks;
  const treated: SpecimenChip | null =
    after && before
      ? { key: "treated", prefix: "treated", name: `${formatDate(after)} – ${formatDate(before)}` }
      : after
        ? { key: "treated", prefix: "treated after", name: formatDate(after) }
        : before
          ? { key: "treated", prefix: "treated before", name: formatDate(before) }
          : null;
  const chips: (SpecimenChip | null)[] = [
    picks.kind ? { key: "kind", prefix: "from a", name: named("kind") } : null,
    // Beside its kind it says which one ("from a Mouse · namely M2"); alone, whose.
    picks.entity ? { key: "entity", prefix: picks.kind ? "namely" : "from", name: named("entity") } : null,
    picks.protocol ? { key: "protocol", prefix: "underwent", name: named("protocol") } : null,
    picks.applied ? { key: "applied", prefix: "applied, carrying", name: named("applied") } : null,
    treated,
    picks.storage ? { key: "storage", prefix: "now in", name: named("storage") } : null,
    picks.shows ? { key: "shows", prefix: "a channel shows", name: named("shows") } : null,
    picks.fluorophore
      ? { key: "fluorophore", prefix: picks.shows ? "through" : "a channel detects", name: named("fluorophore") }
      : null,
  ];
  return chips.filter((chip): chip is SpecimenChip => chip !== null);
};

/** The pill's text: the first two names picked, and how many more. */
export const specimenSummary = (chips: SpecimenChip[]): string => {
  if (!chips.length) return "Any specimen";
  const shown = chips.slice(0, 2).map((chip) => chip.name);
  const more = chips.length - shown.length;
  return `${shown.join(" · ")}${more ? ` +${more}` : ""}`;
};

const labelOf = (options: { value: string; label: string }[], value: string | null) =>
  value === null ? undefined : options.find((option) => option.value === value)?.label;

const Section = ({
  icon: Icon,
  title,
  hint,
  children,
}: {
  icon: LucideIcon;
  title: string;
  hint: string;
  children: ReactNode;
}) => (
  <div className="flex flex-col gap-2">
    <div className="flex items-start gap-2">
      <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
      <div className="flex flex-col">
        <span className="text-xs font-medium">{title}</span>
        <span className="text-xs text-muted-foreground">{hint}</span>
      </div>
    </div>
    <div className="flex flex-wrap items-center gap-2 pl-5.5">{children}</div>
  </div>
);

/** A picked part as a removable chip: the phrase, and an × that drops just it. */
const Chip = ({ chip, onRemove }: { chip: SpecimenChip; onRemove: () => void }) => (
  <span className="inline-flex h-6 max-w-full items-center gap-1 rounded-full border border-primary/30 bg-primary/5 pr-0.5 pl-2.5 text-xs">
    <span className="shrink-0 text-muted-foreground">{chip.prefix}</span>
    <span className="truncate font-medium">{chip.name}</span>
    <button
      type="button"
      aria-label={`Remove "${chip.prefix} ${chip.name}"`}
      onClick={onRemove}
      className="ml-0.5 rounded-full p-1 text-muted-foreground hover:bg-primary/15 hover:text-foreground"
    >
      <X className="h-3 w-3" />
    </button>
  </span>
);

/**
 * The specimen filter: its server filters, a pill that opens the questions, and a `line` of
 * removable chips saying what is picked, for under the filter row.
 */
export const useSpecimenFilter = () => {
  const pickedKind = useUrlPick("specimenKind");
  const entity = useUrlPick("specimenEntity");
  // Another kind leaves the picked one behind: it is of the old kind.
  const kind = {
    ...pickedKind,
    set: (next: string | null) => {
      if (next !== pickedKind.value) entity.clear();
      pickedKind.set(next);
    },
  };
  const protocol = useUrlPick("treated");
  const applied = useUrlPick("applied");
  const storage = useUrlPick("storedIn");
  const shows = useUrlPick("shows");
  const fluorophore = useUrlPick("fluorophore");
  const [after, setAfter] = useQueryState("treatedAfter", parseAsIsoDateTime);
  const [before, setBefore] = useQueryState("treatedBefore", parseAsIsoDateTime);
  // The range picker keeps its own range; remount it when it is cleared from outside.
  const [pickerKey, setPickerKey] = useState(0);
  const [open, setOpen] = useState(false);

  // The same cached lists the pickers show, so a chip names what its picker names.
  const kinds = useKindOptions();
  const specimenKinds = useKindOptions(SPECIMEN_CATEGORIES);
  const entityName = useEntityName(entity.value);
  const protocols = useProtocolOptions();
  const storages = useStorageOptions();

  const picks: SpecimenPicks = {
    kind: kind.value,
    entity: entity.value,
    protocol: protocol.value,
    applied: applied.value,
    after,
    before,
    storage: storage.value,
    shows: shows.value,
    fluorophore: fluorophore.value,
  };
  const chips = specimenChips(picks, {
    kind: labelOf(specimenKinds, kind.value),
    entity: entityName,
    protocol: labelOf(protocols, protocol.value),
    applied: labelOf(kinds, applied.value),
    storage: labelOf(storages, storage.value),
    shows: labelOf(kinds, shows.value),
    fluorophore: labelOf(kinds, fluorophore.value),
  });
  const active = chips.length > 0;

  const afterKey = after?.getTime();
  const beforeKey = before?.getTime();
  const { about, channel } = useMemo(
    () => specimenFilters(picks),
    // The dates are compared by time: the URL parser hands out a fresh Date.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [kind.value, entity.value, protocol.value, applied.value, afterKey, beforeKey, storage.value, shows.value, fluorophore.value],
  );

  const clearTreated = () => {
    void setAfter(null);
    void setBefore(null);
    setPickerKey((key) => key + 1);
  };
  const remove: Record<SpecimenChipKey, () => void> = {
    kind: kind.clear,
    entity: entity.clear,
    protocol: protocol.clear,
    applied: applied.clear,
    treated: clearTreated,
    storage: storage.clear,
    shows: shows.clear,
    fluorophore: fluorophore.clear,
  };
  const clear = () => {
    [kind, entity, protocol, applied, storage, shows, fluorophore].forEach((pick) => pick.clear());
    clearTreated();
  };

  const pill = (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <FilterTrigger active={active} icon={FlaskConical} aria-label="Specimen">
          <span className="max-w-56 truncate">{specimenSummary(chips)}</span>
        </FilterTrigger>
      </PopoverTrigger>
      <PopoverContent align="start" className="flex w-[27rem] flex-col gap-4 p-4">
        <div className="flex flex-col gap-0.5">
          <span className="text-sm font-medium">What the data is about</span>
          <span className="text-xs text-muted-foreground">
            The specimen an image was taken of: a mouse, a slice. An image of a part of one (a
            cell of the slice) counts as the specimen&apos;s, was stained when it was, and is where it is.
          </span>
        </div>
        <Section
          icon={Shapes}
          title="What the specimen is"
          hint="A kind, and maybe one of them -- what is part of it counts: a mouse's slices are the mouse's"
        >
          <KindPicker pick={kind} category={SPECIMEN_CATEGORIES} label="Specimen kind" defaultLabel="Any kind" icon={Shapes} />
          <EntityPicker
            pick={entity}
            kind={kind.value}
            category={SPECIMEN_CATEGORIES}
            label="Specimen"
            defaultLabel={kind.value ? "Any of them" : "Any specimen"}
          />
        </Section>
        <Section
          icon={ClipboardList}
          title="What the specimen underwent"
          hint="A protocol, what was applied (anything carrying it counts), and when"
        >
          <ProtocolPicker pick={protocol} defaultLabel="Any protocol" />
          <KindPicker pick={applied} label="Applied, carrying" defaultLabel="Anything applied" icon={Droplet} />
          <DateTimeRangePicker
            key={pickerKey}
            align="start"
            initialDateFrom={after ?? undefined}
            initialDateTo={before ?? undefined}
            onUpdate={({ range }) => {
              void setAfter(range.from ?? null);
              void setBefore(range.to ?? null);
            }}
          />
        </Section>
        <Section icon={Archive} title="Where it is now" hint="A room or freezer holds what its racks and boxes hold">
          <StoragePicker pick={storage} />
        </Section>
        <Section icon={Microscope} title="What a channel shows" hint="Both on one channel when you pick both">
          <KindPicker pick={shows} label="Shows" defaultLabel="Shows anything" icon={Microscope} />
          <KindPicker pick={fluorophore} label="Fluorophore" defaultLabel="Any fluorophore" icon={Droplet} />
        </Section>
        {active && (
          <div className="flex justify-end border-t pt-3">
            <Button type="button" variant="ghost" size="sm" onClick={clear}>
              <RotateCcw className="mr-2 h-3.5 w-3.5" />
              Reset specimen
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );

  // What is picked, as a line of removable chips under the filter row; nothing when nothing is.
  const line = active ? (
    <div className="flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
      >
        <FlaskConical className="h-3.5 w-3.5" />
        Specimen
      </button>
      {chips.map((chip) => (
        <Chip key={chip.key} chip={chip} onRemove={remove[chip.key]} />
      ))}
    </div>
  ) : null;

  return { about, channel, active, clear, pill, line };
};
