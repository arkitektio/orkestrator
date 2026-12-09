import { useCallback } from "react";
import { type StorageOptionsQueryVariables, useStorageOptionsLazyQuery } from "../../api/graphql";
import { pathText } from "./storageFacts";

/**
 * A storage search for a `GraphQLSearchField`: each one labelled by its whole
 * path ("Freezer −80 #2 › Rack 3 › Box 1"), so two boxes of one name differ.
 * `scope` narrows it: `hasSpace` for somewhere to put a thing.
 */
export const useStorageSearch = (scope: Pick<StorageOptionsQueryVariables, "hasSpace" | "hasLayout"> = {}) => {
  const [query] = useStorageOptionsLazyQuery();
  const { hasSpace, hasLayout } = scope;
  return useCallback(
    async ({ variables }: { variables: { search?: string; values?: string[] } }) => {
      const result = await query({ variables: { ...variables, hasSpace, hasLayout } });
      return {
        errors: result.error ? [result.error] : undefined,
        data: result.data && { options: result.data.options.map((option) => ({ value: option.value, label: pathText(option.path) })) },
      };
    },
    [query, hasSpace, hasLayout],
  );
};
