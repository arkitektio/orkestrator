import { useCallback } from "react";
import {
  KindCategory,
  useCreateEntityMutation,
  useEnsureEntityKindMutation,
  useEntityKindOptionsLazyQuery,
  useEntityOptionsLazyQuery,
  useRegionKindOptionsLazyQuery,
} from "../../api/graphql";
import { kindKeyOf } from "./mentionTargets";

type SearchArgs = { search?: string; values?: (string | number)[] };

/** Search kinds; typing a new one makes it (its key from the label). */
export const useKindPicker = () => {
  const [searchKinds] = useEntityKindOptionsLazyQuery();
  const [ensureKind] = useEnsureEntityKindMutation({ refetchQueries: ["GetEntityKinds"] });
  const search = useCallback(
    async ({ search, values }: SearchArgs) => {
      const { data, error } = await searchKinds({ variables: { search, values: values?.map(String) } });
      if (error) throw error;
      return data?.options ?? [];
    },
    [searchKinds],
  );
  const create = useCallback(
    async (label: string) => {
      const key = kindKeyOf(label);
      if (!key) throw new Error(`Name the kind with letters: ${JSON.stringify(label)}`);
      const { data } = await ensureKind({ variables: { input: { key, label } } });
      if (!data) throw new Error(`The kind ${key} wasn't made`);
      return data.ensureEntityKind.id;
    },
    [ensureKind],
  );
  return { search, create };
};

/** Search entities (of one kind, or of these categories, when given); typing a new name makes one of that kind. */
/** What a protocol role admits, for a search offering only what can fill it. */
export type Admits = { kinds?: readonly string[]; categories?: readonly KindCategory[]; tags?: readonly string[] };

export const useEntityPicker = (kind?: string | null, kindKey?: string | null, category?: readonly KindCategory[], admits?: Admits) => {
  const [searchEntities] = useEntityOptionsLazyQuery();
  const [createEntity] = useCreateEntityMutation({ refetchQueries: ["GetEntities"] });
  const search = useCallback(
    async ({ search, values }: SearchArgs) => {
      const by = !kind && !kindKey;
      const scoped = values
        ? {}
        : {
            kind: kind ?? undefined,
            kindKey: kindKey ?? undefined,
            category: by && !admits && category?.length ? [...category] : undefined,
            admittedBy: by && admits ? { kinds: admits.kinds ? [...admits.kinds] : undefined, categories: admits.categories ? [...admits.categories] : undefined, tags: admits.tags ? [...admits.tags] : undefined } : undefined,
          };
      const { data, error } = await searchEntities({ variables: { search, values: values?.map(String), ...scoped } });
      if (error) throw error;
      return data?.options ?? [];
    },
    [searchEntities, kind, kindKey, category, admits],
  );
  const create = useCallback(
    async (name: string) => {
      if (!kind && !kindKey) throw new Error("Pick its kind first, then type the new name");
      const { data } = await createEntity({ variables: { input: { name, kind: kind ?? undefined, kindKey: kindKey ?? undefined } } });
      if (!data) throw new Error(`${name} wasn't made`);
      return data.createEntity.id;
    },
    [createEntity, kind, kindKey],
  );
  return { search, create };
};

/** Search REGION kinds; typing a new one makes it a REGION. */
export const useRegionPicker = () => {
  const [searchRegions] = useRegionKindOptionsLazyQuery();
  const [ensureKind] = useEnsureEntityKindMutation({ refetchQueries: ["GetEntityKinds"] });
  const search = useCallback(
    async ({ search, values }: SearchArgs) => {
      const { data, error } = await searchRegions({ variables: { search, values: values?.map(String) } });
      if (error) throw error;
      return data?.options ?? [];
    },
    [searchRegions],
  );
  const create = useCallback(
    async (label: string) => {
      const key = kindKeyOf(label);
      if (!key) throw new Error(`Name the region with letters: ${JSON.stringify(label)}`);
      const { data } = await ensureKind({ variables: { input: { key, label, category: KindCategory.Region } } });
      if (!data) throw new Error(`The region ${key} wasn't made`);
      return data.ensureEntityKind.id;
    },
    [ensureKind],
  );
  return { search, create };
};
