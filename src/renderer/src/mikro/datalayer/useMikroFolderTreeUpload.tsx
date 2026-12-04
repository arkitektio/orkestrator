import { UploadAlreadyStored, useUploadStore } from "@/core/datalayer/UploadProvider";
import type { DroppedFolder } from "@/core/datalayer/upload/dropped";
import { reportError, toast } from "@/core/notify";
import { useMikro } from "@/mikro/api/funcs";
import {
  EnsureFolderDocument,
  EnsureFolderMutation,
  EnsureFolderMutationVariables,
  From_File_LikeDocument,
  From_File_LikeMutation,
  From_File_LikeMutationVariables,
} from "@/mikro/api/graphql";
import { useMikroBigFileUpload } from "@/mikro/datalayer/useMikroBigFileUpload";
import { useCallback } from "react";
import { noteOf, refusalOf, uploadFolderTree, type TreeUploadResult } from "./folderTreeUpload";

/** Where new folders and files show: the explorer's contents, the folder lists, home. */
const AFTER_FOLDERS = ["Children", "ChildrenCounts", "GetFolders"];
const AFTER_FILES = [...AFTER_FOLDERS, "GetFiles", "HomeRoots"];

/**
 * A folder dropped from the OS, rebuilt in mikro under `target` (a folder id;
 * left out, at the top level): one row in the upload island for the whole tree,
 * linking to its root folder once done.
 *
 * Folders merge by name with what is already there, a file whose copy (same
 * digest) is already in the folder it would land in is skipped, a tree holding a multi-file format (Zarr, VSI, …) is
 * refused before anything is made. The rules are `folderTreeUpload`'s.
 */
export const useMikroFolderTreeUpload = (target?: string) => {
  const client = useMikro();
  const upload = useMikroBigFileUpload();
  const startUpload = useUploadStore((state) => state.startUpload);

  // `ensureFolder`: the folder of that name in that place, whoever made it, made if
  // there is none. Names are unique among siblings (and per organization at the top
  // level, default folders aside), so this is the merge, decided by mikro in one call.
  const folder = useCallback(
    async (parent: string | null, name: string) => {
      if (!client) throw new Error("mikro is not connected");
      const { data } = await client.mutate<EnsureFolderMutation, EnsureFolderMutationVariables>({
        mutation: EnsureFolderDocument,
        variables: { input: { name, parent } },
      });
      if (!data?.ensureFolder) throw new Error(`Couldn't make the folder ${name}`);
      return data.ensureFolder.id;
    },
    [client],
  );

  return useCallback(
    ({ file, tree }: DroppedFolder) => {
      const refusal = refusalOf(tree);
      if (refusal) {
        toast.error(`“${tree.name}” can't be uploaded`, { description: refusal });
        return;
      }

      startUpload<TreeUploadResult>(
        file,
        (_file, { onProgress, signal }) =>
          uploadFolderTree(tree, target ?? null, {
            folder,
            signal,
            // The new folders show while their files are still on the way.
            onFolders: () => void client?.refetchQueries({ include: AFTER_FOLDERS }),
            onProgress: (loaded, total) =>
              onProgress({ lengthComputable: total > 0, loaded, total } as ProgressEvent),
            file: async (entry, into, onLoaded) => {
              const id = crypto.randomUUID();
              const stopProgress = window.api?.onUploadProgress?.(id, (progress: { loaded: number }) =>
                onLoaded(progress.loaded),
              );
              try {
                const key = await upload(entry, { id, signal, onCopy: "skip", copyIn: into });
                if (!client) throw new Error("mikro is not connected");
                await client.mutate<From_File_LikeMutation, From_File_LikeMutationVariables>({
                  mutation: From_File_LikeDocument,
                  variables: { file: key, name: entry.name, folder: into },
                });
                return "uploaded";
              } catch (error) {
                if (error instanceof UploadAlreadyStored) return "skipped";
                throw error;
              } finally {
                stopProgress?.();
              }
            },
          }),
        async (_file, result) => {
          void client?.refetchQueries({ include: AFTER_FILES });
          if (result.failed.length > 0) {
            for (const { file: failed, error } of result.failed) {
              console.warn(`Couldn't upload ${failed.path}`, error);
            }
            const total = result.uploaded + result.skipped + result.failed.length;
            reportError(
              result.failed[0].error,
              `${result.failed.length} of ${total} files in “${tree.name}” couldn't be uploaded`,
            );
          }
          return {
            container: { identifier: "@mikro/folder", id: result.root.id, label: result.root.name },
            note: noteOf(result),
          };
        },
      ).catch((error) => {
        if ((error as Error)?.name === "AbortError") return;
        reportError(error, `Couldn't upload the folder “${tree.name}”`);
      });
    },
    [client, folder, upload, startUpload, target],
  );
};
