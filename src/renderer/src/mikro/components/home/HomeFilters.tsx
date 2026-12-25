import { CollaborationFilter } from "@/core/collaborations/CollaborationFilter";
import { CopyAsCodeButton } from "@/core/debug/CopyAsCode";
import { useSelf } from "@/core/connection/useSelf";
import { useStructureOptions } from "@/core/modules/hooks/useStructureOptions";
import { StructureDisplay } from "@/core/smart/display/StructureDisplay";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/core/ui/command";
import { DateTimeRangePicker } from "@/core/ui/date-time-range-picker";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/core/ui/dropdown-menu";
import { FilterClear, FilterSearchField, FilterTrigger } from "@/core/ui/filter-bar";
import { Popover, PopoverContent, PopoverTrigger } from "@/core/ui/popover";
import { ToggleGroup, ToggleGroupItem } from "@/core/ui/toggle-group";
import {
  parseAsArrayOf,
  parseAsIsoDateTime,
  parseAsString,
  parseAsStringLiteral,
  useQueryState,
} from "@/core/util/hooks/use-search-param-state";
import { cn } from "@/core/util/utils";
import { useDebounce } from "@uidotdev/usehooks";
import { Check, Shapes, Users, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  ArrayDatasetSpec,
  ChannelInput,
  EntityFilter,
  LineageStepInput,
  HomeRootsDocument,
  MeasuredRootFilter,
  ReadFilterInput,
  useHomeFilterOptionsQuery,
} from "../../api/graphql";
import { AppFilter } from "../filter/AppFilter";
import { AxisFilter } from "../filter/AxisFilter";
import { type AxisShape, axisConstraints, decodeShape, encodeShape } from "../filter/axisShape";
import { HOME_PAGE_SIZE } from "./paging";
import { useSpecimenFilter } from "../filter/SpecimenFilter";
import { useDerivedFilter } from "../filter/DerivedFilter";
import { useRecordedFilter } from "../filter/RecordedFilter";
import { ADATASET_SPEC_BY_SLUG, ADATASET_SPECS } from "../../specs";

const SPEC_SLUGS = ADATASET_SPECS.map((entry) => entry.slug) as [string, ...string[]];

/** Which time a date range is read against. */
export const TIME_AXES = ["acquired", "created"] as const;
export type TimeAxis = (typeof TIME_AXES)[number];

export type HomeFilterState = {
  /** Text the name holds. */
  search: string;
  /** The creator's sub. */
  user: string | null;
  collaboration: string | null;
  axis: TimeAxis;
  from: Date | null;
  to: Date | null;
  /** Every one of these, as `ArrayDatasetFilter.spec` reads them. */
  specs: ArrayDatasetSpec[];
  /** The identifier of the app it was made with. */
  app: string | null;
  /** What axes it has, as the Shape pill builds them. */
  shape?: AxisShape;
};

/**
 * The filter row as `measuredRoots`' `MeasuredRootFilter`. A field is omitted,
 * never sent as null, when it does not narrow, so an untouched row asks exactly
 * what the unfiltered page asked. The range goes to the acquisition or the
 * creation fields, never both. `specimen` is what the Specimen pill asks
 * (`specimenFilters`): what the data is about, and what a channel shows.
 * `read` is how it was recorded, as the Recorded pill asks it.
 */
export const homeRootFilter = (
  { search, user, collaboration, axis, from, to, specs, app, shape = [] }: HomeFilterState,
  specimen: { about?: EntityFilter; channel?: ChannelInput } = {},
  derived?: LineageStepInput[],
  read?: ReadFilterInput,
): MeasuredRootFilter => {
  const text = search.trim();
  const after = from?.toISOString();
  const before = to?.toISOString();
  return {
    ...(text ? { search: text } : {}),
    ...(user ? { owner: user } : {}),
    ...(collaboration ? { collaboration } : {}),
    ...(app ? { app } : {}),
    ...(specs.length ? { spec: specs } : {}),
    ...(shape.length ? { axes: axisConstraints(shape) } : {}),
    ...(axis === "acquired"
      ? { ...(after ? { acquiredAfter: after } : {}), ...(before ? { acquiredBefore: before } : {}) }
      : { ...(after ? { createdAfter: after } : {}), ...(before ? { createdBefore: before } : {}) }),
    ...(specimen.about ? { about: specimen.about } : {}),
    ...(specimen.channel ? { channel: specimen.channel } : {}),
    ...(derived && derived.length > 0 ? { derived } : {}),
    ...(read ? { read } : {}),
  };
};

/**
 * The home page's filters, kept in the URL so a filtered home is a link. Only
 * what was changed is written: an untouched home has a clean URL.
 */
export const useHomeFilters = () => {
  const [search, setSearch] = useQueryState("search", parseAsString.withDefault(""));
  // Debounced so a keystroke does not refetch; the field shows what was typed at once.
  const debouncedSearch = useDebounce(search.trim(), 400);
  const [user, setUser] = useQueryState("user", parseAsString);
  const [collaboration, setCollaboration] = useQueryState("collab", parseAsString);
  const [app, setApp] = useQueryState("app", parseAsString);
  const [axis, setAxis] = useQueryState("axis", parseAsStringLiteral(TIME_AXES).withDefault("acquired"));
  const [from, setFrom] = useQueryState("from", parseAsIsoDateTime);
  const [to, setTo] = useQueryState("to", parseAsIsoDateTime);
  const [shapeText, setShapeText] = useQueryState("shape", parseAsString);
  const shape = useMemo(() => decodeShape(shapeText), [shapeText]);
  const [specSlugs, setSpecSlugs] = useQueryState(
    "spec",
    parseAsArrayOf(parseAsStringLiteral(SPEC_SLUGS)).withDefault([]),
  );
  // What the data is about: its own URL keys, its own pill.
  const specimen = useSpecimenFilter();
  // What was made from it, step by step: likewise.
  const path = useDerivedFilter();
  // Which parts recorded it, and how they were set: likewise.
  const recorded = useRecordedFilter();

  // Unknown slugs (a hand-edited URL) drop out rather than reaching the server.
  const specKey = specSlugs.join(",");
  const specs = useMemo(
    () => specSlugs.flatMap((slug) => ADATASET_SPEC_BY_SLUG[slug]?.spec ?? []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [specKey],
  );

  const state: HomeFilterState = { search, user, collaboration, axis, from, to, specs, app, shape };
  const fromKey = from?.getTime();
  const toKey = to?.getTime();
  const filters = useMemo(
    () =>
      homeRootFilter(
        { search: debouncedSearch, user, collaboration, axis, from, to, specs, app, shape },
        { about: specimen.about, channel: specimen.channel },
        path.derived,
        recorded.read,
      ),
    // The dates are compared by time: the URL parser hands out a fresh Date.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [debouncedSearch, user, collaboration, axis, fromKey, toKey, specs, app, shape, specimen.about, specimen.channel, path.derived, recorded.read],
  );

  return {
    state,
    filters,
    // The typed text counts at once, so Clear shows while the search is still settling.
    active: Object.keys(filters).length > 0 || search.trim().length > 0 || recorded.active,
    setSearch: (next: string) => setSearch(next || null),
    setUser,
    setCollaboration,
    setApp,
    specSlugs,
    setSpecSlugs: (next: string[]) => setSpecSlugs(next.length ? next : null),
    setShape: (next: AxisShape) => setShapeText(next.length ? encodeShape(next) : null),
    setAxis: (next: TimeAxis) => setAxis(next === "acquired" ? null : next),
    setRange: (next: { from?: Date; to?: Date }) => {
      setFrom(next.from ?? null);
      setTo(next.to ?? null);
    },
    specimen,
    path,
    recorded,
    clear: () => {
      specimen.clear();
      path.clear();
      recorded.clear();
      setSearch(null);
      setUser(null);
      setCollaboration(null);
      setApp(null);
      setAxis(null);
      setFrom(null);
      setTo(null);
      setSpecSlugs(null);
      setShapeText(null);
    },
  };
};

export type HomeFilters = ReturnType<typeof useHomeFilters>;

/** A person in the menu: a small avatar and their name. */
const PersonFace = ({ sub, label }: { sub: string; label?: string }) => (
  <span className="flex min-w-0 items-center gap-2">
    <StructureDisplay
      identifier="@lok/user"
      id={sub}
      variant="avatar"
      className="size-5 [&_[data-slot=avatar-fallback]]:text-[10px]"
    />
    <span className="truncate">
      {label ?? <StructureDisplay identifier="@lok/user" id={sub} variant="inline" fallback={sub} />}
    </span>
  </span>
);

/** Who made it: the organization's members, "Me" first. */
export const PeopleFilter = ({
  value,
  onChange,
  members,
}: {
  value: string | null;
  onChange: (sub: string | null) => void;
  members: string[];
}) => {
  const [open, setOpen] = useState(false);
  const { userId } = useSelf();
  const others = members.filter((sub) => sub !== userId);
  const pick = (sub: string | null) => {
    onChange(sub);
    setOpen(false);
  };

  // Names for the members (and the picked one), so the menu searches by name.
  const lookup = useStructureOptions("@lok/user");
  const [names, setNames] = useState<Record<string, string>>({});
  const wanted = [...new Set([...members, ...(value ? [value] : [])])].sort();
  const wantedKey = wanted.join(",");
  useEffect(() => {
    if (!lookup || !wanted.length) return;
    let cancelled = false;
    lookup({ values: wanted }).then((found) => {
      if (!cancelled) setNames(Object.fromEntries(found.map((option) => [option.value, option.label])));
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lookup, wantedKey]);

  const tick = (on: boolean) => <Check className={cn("ml-auto size-3.5 shrink-0", !on && "invisible")} />;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <FilterTrigger active={!!value} icon={Users} aria-label="Created by">
          {value ? (
            <span className="flex max-w-40 items-center gap-1.5">
              <StructureDisplay
                identifier="@lok/user"
                id={value}
                variant="avatar"
                className="size-4 [&_[data-slot=avatar-fallback]]:text-[8px]"
              />
              <span className="truncate">
                {value === userId ? (
                  "Me"
                ) : (
                  names[value] ?? <StructureDisplay identifier="@lok/user" id={value} variant="inline" fallback={value} />
                )}
              </span>
            </span>
          ) : (
            "Anyone"
          )}
        </FilterTrigger>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-60 p-0">
        <Command>
          <CommandInput placeholder="Search people…" />
          <CommandList>
            <CommandEmpty>No one matches.</CommandEmpty>
            <CommandGroup>
              <CommandItem value="anyone" onSelect={() => pick(null)}>
                <span className="flex items-center gap-2">
                  <span className="flex size-5 items-center justify-center rounded-full bg-muted text-muted-foreground">
                    <Users className="size-3" />
                  </span>
                  Anyone
                </span>
                {tick(!value)}
              </CommandItem>
              {userId && (
                <CommandItem value="me" keywords={names[userId] ? [names[userId]] : undefined} onSelect={() => pick(userId)}>
                  <PersonFace sub={userId} label="Me" />
                  {tick(value === userId)}
                </CommandItem>
              )}
            </CommandGroup>
            {others.length > 0 && (
              <>
                <CommandSeparator />
                <CommandGroup heading="Members">
                  {others.map((sub) => (
                    <CommandItem
                      key={sub}
                      value={sub}
                      keywords={names[sub] ? [names[sub]] : undefined}
                      onSelect={() => pick(sub)}
                    >
                      <PersonFace sub={sub} label={names[sub]} />
                      {tick(value === sub)}
                    </CommandItem>
                  ))}
                </CommandGroup>
              </>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
};

/**
 * What kind of image: the spec catalog the array-dataset list offers. A
 * dataset has one spatial spec, so ticking a second replaces the first
 * (together they would match nothing); the acquisition modifiers stack.
 */
const SpecFilter = ({ value, onChange }: { value: string[]; onChange: (slugs: string[]) => void }) => {
  const picked = ADATASET_SPECS.filter((entry) => value.includes(entry.slug));
  const spatial = ADATASET_SPECS.filter((entry) => entry.kind === "spatial");
  const modifiers = ADATASET_SPECS.filter((entry) => entry.kind === "modifier");
  const spatialSlugs = new Set(spatial.map((entry) => entry.slug));

  const toggle = (slug: string, checked: boolean) => {
    if (!checked) return onChange(value.filter((entry) => entry !== slug));
    const rest = spatialSlugs.has(slug) ? value.filter((entry) => !spatialSlugs.has(entry)) : value;
    onChange([...rest, slug]);
  };
  const item = (entry: (typeof ADATASET_SPECS)[number]) => (
    <DropdownMenuCheckboxItem
      key={entry.slug}
      checked={value.includes(entry.slug)}
      onCheckedChange={(checked) => toggle(entry.slug, checked)}
      onSelect={(event) => event.preventDefault()}
    >
      <entry.icon className="h-3.5 w-3.5 text-muted-foreground" />
      {entry.label}
    </DropdownMenuCheckboxItem>
  );

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <FilterTrigger active={picked.length > 0} icon={Shapes} aria-label="Spec">
          <span className="max-w-48 truncate">
            {picked.length ? picked.map((entry) => entry.label).join(" · ") : "Any spec"}
          </span>
        </FilterTrigger>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-52">
        <DropdownMenuLabel>Spatial (pick one)</DropdownMenuLabel>
        {spatial.map(item)}
        <DropdownMenuSeparator />
        <DropdownMenuLabel>Acquisition</DropdownMenuLabel>
        {modifiers.map(item)}
        {picked.length > 0 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => onChange([])}>
              <X className="h-3.5 w-3.5" />
              Any spec
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

/**
 * The home page's filter row: what it is called, who made it, which collaboration holds it,
 * which app it was made with, what kind of image it is, what it is about (the specimen's
 * history, where it is stored, what a channel shows: the picked parts read as chips under
 * the row), how it was recorded, and when — acquired (what the microscope recorded) or created (when it came in).
 * One quiet line over the grid; a filter that narrows is tinted.
 */
export const HomeFilterBar = ({ filters }: { filters: HomeFilters }) => {
  const { state, active, setSearch, setUser, setCollaboration, setApp, specSlugs, setSpecSlugs, setShape, setAxis, setRange, specimen, path, recorded, clear } = filters;
  const { data } = useHomeFilterOptionsQuery({ fetchPolicy: "cache-first" });
  // The range picker keeps its own range; remount it when the range is reset
  // from outside (Clear), so it does not keep showing the old one.
  const [pickerKey, setPickerKey] = useState(0);
  const members = useMemo(
    () => [...new Set((data?.members ?? []).map((member) => member.user.sub))],
    [data?.members],
  );
  const hasRange = !!(state.from || state.to);

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <FilterSearchField value={state.search} onChange={setSearch} placeholder="Search by name…" />
        <PeopleFilter value={state.user} onChange={setUser} members={members} />
        {/* lok's collaborations, by key: `RootFilter.collaboration` takes it. */}
        <CollaborationFilter value={state.collaboration} onChange={setCollaboration} />
        <AppFilter value={state.app} onChange={setApp} />
        <SpecFilter value={specSlugs} onChange={setSpecSlugs} />
        <AxisFilter value={state.shape ?? []} onChange={setShape} />
        {specimen.pill}
        {recorded.pill}
        {path.pill}
        <div className="flex items-center gap-1.5">
          <ToggleGroup
            type="single"
            size="sm"
            variant="outline"
            value={state.axis}
            onValueChange={(next) => next && setAxis(next as TimeAxis)}
            aria-label="Date is"
            // A pill, like the filters beside it: round ends, the chosen half tinted.
            className="rounded-full!"
          >
            <ToggleGroupItem
              value="acquired"
              className="h-8 rounded-l-full! px-3! text-xs/relaxed font-normal text-muted-foreground data-[state=on]:bg-primary/10 data-[state=on]:text-foreground"
            >
              Acquired
            </ToggleGroupItem>
            <ToggleGroupItem
              value="created"
              className="h-8 rounded-r-full! px-3! text-xs/relaxed font-normal text-muted-foreground data-[state=on]:bg-primary/10 data-[state=on]:text-foreground"
            >
              Created
            </ToggleGroupItem>
          </ToggleGroup>
          <DateTimeRangePicker
            key={pickerKey}
            align="start"
            initialDateFrom={state.from ?? undefined}
            initialDateTo={state.to ?? undefined}
            onUpdate={({ range }) => setRange({ from: range.from, to: range.to })}
          />
        </div>
        {active && (
          <FilterClear
            onClear={() => {
              clear();
              setPickerKey((key) => key + 1);
            }}
          />
        )}
        {/* Developers only: the grid's first page, asked exactly as RecentData asks it. */}
        <CopyAsCodeButton
          service="mikro"
          document={HomeRootsDocument}
          variables={{ pagination: { offset: 0, limit: HOME_PAGE_SIZE }, filters: filters.filters }}
        />
      </div>
      {specimen.line}
      {((state.axis === "acquired" && hasRange) || state.specs.length > 0 || (state.shape?.length ?? 0) > 0 || specimen.active) && (
        <p className="px-0.5 text-xs text-muted-foreground">
          {state.specs.length > 0 || (state.shape?.length ?? 0) > 0 || specimen.active
            ? "Only images and the files they came from are listed: a file shows when one of its images matches."
            : "Only images and the files they came from have an acquisition time."}
        </p>
      )}
      {filters.filters.read && <p className="px-0.5 text-xs text-muted-foreground">Data whose recording nobody described is not listed.</p>}
    </div>
  );
};
