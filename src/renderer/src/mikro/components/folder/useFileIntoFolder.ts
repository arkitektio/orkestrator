import { Structure } from "@/core/types";
import {
  usePutArrayDatasetsInFolderMutation,
  usePutFilesInFolderMutation,
  usePutFoldersInFolderMutation,
  usePutTableDatasetsInFolderMutation,
} from "@/mikro/api/graphql";
import { useCallback } from "react";

/** Where things are being filed: a folder, and the folders it sits in. */
export type FilingTarget = {
  id: string;
  /** Every folder above the target. A folder among them cannot go into it. */
  ancestorIds: readonly string[];
};

/** The kinds a folder files, each through its own `put*InFolder` mutation. */
export const FILEABLE_IDENTIFIERS = [
  "@mikro/folder",
  "@mikro/file",
  "@mikro/arraydataset",
  "@mikro/tabledataset",
] as const;

/**
 * Whether filing `structure` into `target` would make no sense: a folder into
 * itself, or into a folder inside it (that would hang the tree off itself).
 * We only know the target's ancestors, which is exactly what that takes.
 */
export const refusesInto = (target: FilingTarget, structure: Structure): boolean =>
  structure.identifier === "@mikro/folder" &&
  (structure.id === target.id || target.ancestorIds.includes(structure.id));

/**
 * Moves dropped structures into a folder: the explorer's drop target and every
 * segment of the path bar file through this, so both refuse the same things
 * and refresh the same lists.
 *
 * Resolves with how many were filed; rejects on the first failed mutation
 * (the caller reports it).
 */
export const useFileIntoFolder = () => {
  const refresh = {
    refetchQueries: ["Children", "ChildrenCounts"],
    awaitRefetchQueries: true,
  };
  const [putFolders] = usePutFoldersInFolderMutation(refresh);
  const [putFiles] = usePutFilesInFolderMutation(refresh);
  const [putArrayDatasets] = usePutArrayDatasetsInFolderMutation(refresh);
  const [putTableDatasets] = usePutTableDatasetsInFolderMutation(refresh);

  return useCallback(
    async (
      structures: readonly Structure[],
      target: FilingTarget,
      /** Leave these out, e.g. what the folder already holds. */
      skip?: (structure: Structure) => boolean,
    ): Promise<number> => {
      const idsFor = (identifier: string) =>
        structures
          .filter(
            (item) =>
              item.identifier === identifier &&
              !refusesInto(target, item) &&
              !(skip?.(item) ?? false),
          )
          .map((item) => item.id);

      // One mutation per kind: the backend files each kind separately.
      const filings = [
        [idsFor("@mikro/folder"), putFolders],
        [idsFor("@mikro/file"), putFiles],
        [idsFor("@mikro/arraydataset"), putArrayDatasets],
        [idsFor("@mikro/tabledataset"), putTableDatasets],
      ] as const;

      let filed = 0;
      for (const [selfs, mutate] of filings) {
        if (selfs.length === 0) continue;
        await mutate({ variables: { selfs, other: target.id } });
        filed += selfs.length;
      }
      return filed;
    },
    [putFolders, putFiles, putArrayDatasets, putTableDatasets],
  );
};
