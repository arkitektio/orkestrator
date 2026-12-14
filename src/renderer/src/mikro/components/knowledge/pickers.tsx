import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/core/ui/command";
import { type FilterOption, FilterPicker, FilterTrigger } from "@/core/ui/filter-bar";
import { Popover, PopoverContent, PopoverTrigger } from "@/core/ui/popover";
import { useDebounce } from "@uidotdev/usehooks";
import { Archive, Briefcase, Check, ClipboardList, Fingerprint, type LucideIcon, Shapes, Tag } from "lucide-react";
import { useState } from "react";
import {
  EventCategory,
  KindCategory,
  useGetEntityKindsQuery,
  useGetProjectsQuery,
  useGetProtocolsQuery,
  useGetStoragesQuery,
  useEntityPickerOptionsQuery,
} from "../../api/graphql";
import { CATEGORY_LABEL } from "../entity/categories";

type Pick = { value: string | null; set: (next: string | null) => void };

/** What data is taken of: a mouse, a slice. Never a structure or a reagent. */
export const SPECIMEN_CATEGORIES = [KindCategory.Specimen];

const THINGS = [KindCategory.Specimen, KindCategory.Structure, KindCategory.Reagent];

/** A category from the URL, or none for a value that is not one. */
export const categoryOf = (value: string | null): KindCategory | undefined =>
  Object.values(KindCategory).find((category) => category === value);

export const CategoryPicker = ({ pick, reagents = true, label = "Any category" }: { pick: Pick; reagents?: boolean; label?: string }) => (
  <FilterPicker
    icon={Shapes}
    label="Category"
    value={pick.value}
    onChange={pick.set}
    defaultLabel={label}
    options={THINGS.filter((category) => reagents || category !== KindCategory.Reagent).map((category) => ({ value: category, label: CATEGORY_LABEL[category] }))}
  />
);

const EVENT_CATEGORY_LABEL: Record<EventCategory, string> = {
  [EventCategory.Procedure]: "Procedures",
  [EventCategory.Measurement]: "Measurements",
  [EventCategory.Occurrence]: "Occurrences",
};

/** An event category from the URL, or none for a value that is not one. */
export const eventCategoryOf = (value: string | null): EventCategory | undefined =>
  Object.values(EventCategory).find((category) => category === value);

export const EventCategoryPicker = ({ pick }: { pick: Pick }) => (
  <FilterPicker
    icon={Shapes}
    label="What"
    value={pick.value}
    onChange={pick.set}
    defaultLabel="Every event"
    options={Object.values(EventCategory).map((category) => ({ value: category, label: EVENT_CATEGORY_LABEL[category] }))}
  />
);

/**
 * A kind. `label`/`defaultLabel`/`icon` say what the pick means where it is not "the
 * kind of the thing" (stained with, a channel shows); `category` narrows the offer to
 * one category or several.
 */
/**
 * The options each picker offers, as hooks of their own so a summary of what is picked
 * (a pill's label, a chip) names it from the very same cached list.
 */
export const useKindOptions = (category?: KindCategory | KindCategory[]): FilterOption[] => {
  const categories = category === undefined ? THINGS : Array.isArray(category) ? category : [category];
  const { data } = useGetEntityKindsQuery({
    variables: { filters: { category: categories }, pagination: { limit: 300 } },
    fetchPolicy: "cache-first",
  });
  return (data?.entityKinds ?? []).map((kind) => ({ value: kind.id, label: kind.label }));
};

export const useProtocolOptions = (): FilterOption[] => {
  const { data } = useGetProtocolsQuery({ variables: { pagination: { limit: 200 } }, fetchPolicy: "cache-first" });
  return (data?.protocols ?? []).map((protocol) => ({ value: protocol.id, label: protocol.name }));
};

/** Storages by their path (Basement › Freezer B2): names repeat across rooms. */
export const useStorageOptions = (): FilterOption[] => {
  const { data } = useGetStoragesQuery({ variables: { pagination: { limit: 300 } }, fetchPolicy: "cache-first" });
  return (data?.storages ?? []).map((storage) => ({
    value: storage.id,
    label: storage.path.length ? storage.path.map((step) => step.name).join(" › ") : storage.name,
  }));
};

export const KindPicker = ({
  pick,
  category,
  label = "Kind",
  defaultLabel = "Any kind",
  icon = Tag,
}: {
  pick: Pick;
  category?: KindCategory | KindCategory[];
  label?: string;
  defaultLabel?: string;
  icon?: LucideIcon;
}) => {
  const options = useKindOptions(category);
  return (
    <FilterPicker
      icon={icon}
      label={label}
      value={pick.value}
      onChange={pick.set}
      defaultLabel={defaultLabel}
      searchable
      options={options}
    />
  );
};

export const ProjectPicker = ({ pick }: { pick: Pick }) => {
  const { data } = useGetProjectsQuery({ variables: { pagination: { limit: 200 } }, fetchPolicy: "cache-first" });
  return (
    <FilterPicker
      icon={Briefcase}
      label="Project"
      value={pick.value}
      onChange={pick.set}
      defaultLabel="Any project"
      searchable
      options={(data?.projects ?? []).map((project) => ({ value: project.id, label: project.name }))}
    />
  );
};

export const ProtocolPicker = ({ pick, defaultLabel = "Any protocol" }: { pick: Pick; defaultLabel?: string }) => {
  const options = useProtocolOptions();
  return (
    <FilterPicker
      icon={ClipboardList}
      label="Protocol"
      value={pick.value}
      onChange={pick.set}
      defaultLabel={defaultLabel}
      searchable
      options={options}
    />
  );
};

/** A storage, labelled by its path (Basement › Freezer B2): names repeat across rooms. */
export const StoragePicker = ({ pick, defaultLabel = "Anywhere" }: { pick: Pick; defaultLabel?: string }) => {
  const options = useStorageOptions();
  return (
    <FilterPicker
      icon={Archive}
      label="Stored in"
      value={pick.value}
      onChange={pick.set}
      defaultLabel={defaultLabel}
      searchable
      options={options}
    />
  );
};

/** The name of one entity, by its id; undefined while it loads or with no id. */
export const useEntityName = (id: string | null): string | undefined => {
  const { data } = useEntityPickerOptionsQuery({
    variables: { values: id ? [id] : [] },
    skip: !id,
    fetchPolicy: "cache-first",
  });
  return data?.options.find((option) => option.value === id)?.label;
};

/**
 * One entity -- a specimen: that mouse, that slice -- searched by name on the server as you
 * type, of `kind` when one is given and of `category` (kinds of these categories only).
 * There can be thousands, so nothing is listed whole.
 */
export const EntityPicker = ({
  pick,
  kind,
  category,
  label = "Entity",
  defaultLabel = "Any one",
}: {
  pick: Pick;
  kind?: string | null;
  category?: readonly KindCategory[];
  label?: string;
  defaultLabel?: string;
}) => {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const search = useDebounce(text.trim(), 250);
  const { data, loading } = useEntityPickerOptionsQuery({
    variables: { search: search || null, kinds: kind ? [kind] : null, category: category ? [...category] : null },
    skip: !open,
    fetchPolicy: "cache-and-network",
  });
  const name = useEntityName(pick.value);
  const pickOne = (next: string | null) => {
    pick.set(next);
    setOpen(false);
    setText("");
  };
  const options = data?.options ?? [];

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <FilterTrigger active={pick.value !== null} icon={Fingerprint} aria-label={label}>
          <span className="max-w-40 truncate">{pick.value === null ? defaultLabel : (name ?? "…")}</span>
        </FilterTrigger>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-0">
        <Command shouldFilter={false}>
          <CommandInput value={text} onValueChange={setText} placeholder="Search by name…" />
          <CommandList>
            <CommandEmpty>{loading ? "Searching…" : "No one by that name"}</CommandEmpty>
            {!search && (
              <CommandGroup>
                <CommandItem value="any" onSelect={() => pickOne(null)}>
                  {defaultLabel}
                  {pick.value === null && <Check className="ml-auto h-4 w-4" />}
                </CommandItem>
              </CommandGroup>
            )}
            {options.length > 0 && (
              <CommandGroup>
                {options.map((option) => (
                  <CommandItem key={option.value} value={option.value} onSelect={() => pickOne(option.value)}>
                    <span className="truncate">{option.label}</span>
                    {!kind && <span className="shrink-0 text-xs text-muted-foreground">{option.kind.label}</span>}
                    {pick.value === option.value && <Check className="ml-auto h-4 w-4 shrink-0" />}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
};
