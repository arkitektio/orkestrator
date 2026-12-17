import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator } from "@/core/ui/command";
import { FilterClear, FilterPicker, FilterToggle, FilterTrigger } from "@/core/ui/filter-bar";
import { Popover, PopoverContent, PopoverTrigger } from "@/core/ui/popover";
import { cn } from "@/core/util/utils";
import { StructureDisplay } from "@/core/smart/display/StructureDisplay";
import { AppWindow, Boxes, Check, FunctionSquare, Group, Unlink, User, UserRoundPen, Workflow, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { type Grouping, GROUPING_LABEL } from "./lineageBundles";
import { EMPTY_FILTER, Facet, FacetId, hiddenCount, LineageFilter, toggleHidden, UNKNOWN } from "./lineageFilter";

const FACET_ICON: Record<FacetId, LucideIcon> = {
  action: FunctionSquare,
  app: AppWindow,
  user: User,
  step: Workflow,
  object: Boxes,
  origin: UserRoundPen,
};

/** Long lists get a search field; a handful of switches do not need one. */
const SEARCHABLE_FROM = 8;

/**
 * One facet's pill: a list of its values, each a switch (ticked = shown),
 * with how many steps (or objects) carry it. "Only" keeps one value and
 * switches off the rest; "Show all" switches them all back on.
 */
const FacetPicker = ({
  facet,
  filter,
  onChange,
}: {
  facet: Facet;
  filter: LineageFilter;
  onChange: (next: LineageFilter) => void;
}) => {
  const [open, setOpen] = useState(false);
  const hidden = filter.hidden[facet.id] ?? [];
  const off = facet.values.filter((value) => hidden.includes(value.value)).length;
  const Icon = FACET_ICON[facet.id];
  const setHidden = (values: string[]) => onChange({ ...filter, hidden: { ...filter.hidden, [facet.id]: values } });

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <FilterTrigger active={off > 0} icon={Icon} aria-label={`Filter by ${facet.label.toLowerCase()}`} className="bg-background">
          {facet.label}
          {off > 0 && <span className="text-muted-foreground">· {off} hidden</span>}
        </FilterTrigger>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-0">
        <Command>
          {facet.values.length >= SEARCHABLE_FROM && <CommandInput placeholder={`Search ${facet.label.toLowerCase()}…`} />}
          <CommandList>
            <CommandEmpty>Nothing matches.</CommandEmpty>
            <CommandGroup>
              <CommandItem value="__show_all" onSelect={() => setHidden([])} disabled={off === 0}>
                Show all
              </CommandItem>
            </CommandGroup>
            <CommandSeparator />
            <CommandGroup heading={facet.id === "step" || facet.id === "action" ? "Steps made with this" : "Objects made with this"}>
              {facet.values.map((value) => {
                const shown = !hidden.includes(value.value);
                return (
                  <CommandItem
                    key={value.value}
                    value={`${value.label} ${value.value}`}
                    onSelect={() => onChange(toggleHidden(filter, facet.id, value.value))}
                    className="group"
                  >
                    <Check className={cn("h-4 w-4 shrink-0", shown ? "opacity-100" : "opacity-0")} />
                    <span className={cn("min-w-0 flex-1 truncate", !shown && "text-muted-foreground line-through")}>
                      {facet.id === "user" && value.value !== UNKNOWN ? (
                        // lok names the user; the sub is the fallback (and what search matches).
                        <StructureDisplay identifier="@lok/user" id={value.value} variant="inline" fallback={value.label} />
                      ) : (
                        value.label
                      )}
                    </span>
                    <button
                      type="button"
                      className="hidden shrink-0 rounded px-1 text-[10px] text-muted-foreground hover:bg-accent hover:text-foreground group-data-[selected=true]:inline"
                      onClick={(event) => {
                        event.stopPropagation();
                        setHidden(facet.values.filter((other) => other.value !== value.value).map((other) => other.value));
                      }}
                    >
                      Only
                    </button>
                    <span className="shrink-0 font-mono text-[10px] text-muted-foreground">{value.count}</span>
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
};

/**
 * The lineage canvas' filter row: one pill per facet of what is drawn
 * (the function each step ran, the app and user each object was made with,
 * kind of derivation, kind of object, whether a person judged it), and whether objects
 * no shown step reaches any more are dropped too. First, what the lines are
 * grouped by (only what any of them can be).
 */
export const LineageFilterBar = ({
  facets,
  filter,
  onChange,
  by,
  groupings,
  onByChange,
}: {
  facets: Facet[];
  filter: LineageFilter;
  onChange: (next: LineageFilter) => void;
  by: Grouping | null;
  /** What the drawn lines can be grouped by. */
  groupings: readonly Grouping[];
  onByChange: (next: Grouping | null) => void;
}) => (
  <div className="flex flex-wrap items-center gap-1.5">
    {groupings.length > 0 && (
      <FilterPicker
        icon={Group}
        label="Group lines"
        value={by}
        onChange={(next) => onByChange(next as Grouping | null)}
        defaultLabel="Not grouped"
        heading="Group lines"
        options={groupings.map((value) => ({ value, label: GROUPING_LABEL[value] }))}
      />
    )}
    {facets.map((facet) => (
      <FacetPicker key={facet.id} facet={facet} filter={filter} onChange={onChange} />
    ))}
    {hiddenCount(filter) > 0 && (
      <>
        <FilterToggle
          pressed={filter.pruneUnconnected}
          onPressedChange={(pruneUnconnected) => onChange({ ...filter, pruneUnconnected })}
          icon={Unlink}
          className="bg-background"
          title="Also hide objects no shown step connects to this one"
        >
          Hide unconnected
        </FilterToggle>
        <FilterClear onClear={() => onChange({ ...EMPTY_FILTER, pruneUnconnected: filter.pruneUnconnected })} />
      </>
    )}
  </div>
);
