import { type FilterOption, FilterPicker } from "@/core/ui/filter-bar";
import { Archive, Briefcase, ClipboardList, type LucideIcon, Shapes, Tag } from "lucide-react";
import {
  KindCategory,
  useGetEntityKindsQuery,
  useGetProjectsQuery,
  useGetProtocolsQuery,
  useGetStoragesQuery,
} from "../../api/graphql";
import { CATEGORY_LABEL } from "../entity/categories";

type Pick = { value: string | null; set: (next: string | null) => void };

export const SAMPLE_CATEGORIES = [KindCategory.Subject, KindCategory.Specimen, KindCategory.Structure, KindCategory.Other];

const THINGS = [KindCategory.Subject, KindCategory.Specimen, KindCategory.Structure, KindCategory.Reagent, KindCategory.Other];

/** A category from the URL, or none for a value that is not one. */
export const categoryOf = (value: string | null): KindCategory | undefined =>
  Object.values(KindCategory).find((category) => category === value);

export const CategoryPicker = ({ pick, regions = false, reagents = true, label = "Any category" }: { pick: Pick; regions?: boolean; reagents?: boolean; label?: string }) => (
  <FilterPicker
    icon={Shapes}
    label="Category"
    value={pick.value}
    onChange={pick.set}
    defaultLabel={label}
    options={[...THINGS.filter((category) => reagents || category !== KindCategory.Reagent), ...(regions ? [KindCategory.Region] : [])].map((category) => ({ value: category, label: CATEGORY_LABEL[category] }))}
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
