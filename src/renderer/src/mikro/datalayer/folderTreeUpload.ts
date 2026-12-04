import type { DroppedFolderTree } from "@/core/datalayer/upload/dropped";

/**
 * Rebuilding a dropped folder in mikro, without React or a client: the hook
 * (`useMikroFolderTreeUpload`) hands in how a folder is found or made and how
 * one file goes up.
 *
 * Folders MERGE: a folder of the same name under the same parent is reused,
 * so dropping the same tree again fills in what is missing instead of making
 * a second copy. A file already in the folder it would land in (same digest)
 * is skipped, so a second drop sends only what is new. A file
 * that fails does not stop the others; it is counted and the rest go on.
 */

export type TreeFile = DroppedFolderTree["files"][number];

/** What became of one file: sent, or left out because mikro already holds it. */
export type FileResult = "uploaded" | "skipped";

export type TreeUploadResult = {
  root: { id: string; name: string };
  uploaded: number;
  skipped: number;
  failed: { file: TreeFile; error: unknown }[];
};

export type TreeUploadDeps = {
  /** The folder called `name` directly under `parent` (`null` = top level), made if there is none. */
  folder: (parent: string | null, name: string) => Promise<string>;
  /** Send one file into a folder; `onLoaded` reports its bytes so far. */
  file: (file: TreeFile, folder: string, onLoaded: (bytes: number) => void) => Promise<FileResult>;
  /** Called once every folder exists, before the first file. */
  onFolders?: () => void;
  onProgress?: (loaded: number, total: number) => void;
  signal?: AbortSignal;
  /** Files in flight at once. */
  concurrency?: number;
};

export const DEFAULT_TREE_CONCURRENCY = 4;

const isAbort = (error: unknown) => (error as { name?: string } | null)?.name === "AbortError";

/** The folder a relative path sits in ("" = the root), and its own name. */
export const splitRel = (rel: string): [parent: string, name: string] => {
  const cut = rel.lastIndexOf("/");
  return cut < 0 ? ["", rel] : [rel.slice(0, cut), rel.slice(cut + 1)];
};

/**
 * Why a tree is refused, as a sentence, or nothing. Multi-file formats (a Zarr
 * store, a VSI with its companion folder) are one dataset over many files: sent
 * file by file they would arrive as a heap of chunks, not as the dataset.
 */
export const refusalOf = (tree: DroppedFolderTree): string | undefined => {
  if (tree.multiFile.length === 0) return undefined;
  const named = tree.multiFile
    .slice(0, 3)
    .map(({ rel, format }) => `${rel || tree.name} (${format})`)
    .join(", ");
  const more = tree.multiFile.length > 3 ? ` and ${tree.multiFile.length - 3} more` : "";
  return `It holds data in a multi-file format: ${named}${more}. Multi-file formats can't be uploaded yet.`;
};

/** Run `task` over `items`, at most `limit` at a time; stops taking new items once `signal` aborts. */
export const runPool = async <T,>(
  items: T[],
  limit: number,
  task: (item: T) => Promise<void>,
  signal?: AbortSignal,
) => {
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      signal?.throwIfAborted();
      const item = items[next++];
      await task(item);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
};

/** Rebuild `tree` under `target` (`null` = top level): folders first, parents before children, then the files. */
export const uploadFolderTree = async (
  tree: DroppedFolderTree,
  target: string | null,
  deps: TreeUploadDeps,
): Promise<TreeUploadResult> => {
  const { signal } = deps;
  const ids = new Map<string, string>();
  const root = await deps.folder(target, tree.name);
  ids.set("", root);
  for (const rel of tree.folders) {
    signal?.throwIfAborted();
    const [parent, name] = splitRel(rel);
    const parentId = ids.get(parent);
    if (!parentId) throw new Error(`The folder above ${rel} was never made`);
    ids.set(rel, await deps.folder(parentId, name));
  }
  deps.onFolders?.();

  const total = tree.files.reduce((sum, file) => sum + file.size, 0);
  const loaded = new Map<TreeFile, number>();
  let loadedSum = 0;
  const report = (file: TreeFile, bytes: number) => {
    const clamped = Math.min(bytes, file.size);
    loadedSum += clamped - (loaded.get(file) ?? 0);
    loaded.set(file, clamped);
    deps.onProgress?.(loadedSum, total);
  };

  const result: TreeUploadResult = {
    root: { id: root, name: tree.name },
    uploaded: 0,
    skipped: 0,
    failed: [],
  };
  await runPool(
    tree.files,
    deps.concurrency ?? DEFAULT_TREE_CONCURRENCY,
    async (file) => {
      try {
        const outcome = await deps.file(file, ids.get(file.folder) ?? root, (bytes) => report(file, bytes));
        result[outcome] += 1;
      } catch (error) {
        if (isAbort(error) || signal?.aborted) throw error;
        result.failed.push({ file, error });
      }
      report(file, file.size);
    },
    signal,
  );
  return result;
};

/** What the island says beside a finished tree's name. */
export const noteOf = (result: TreeUploadResult): string | undefined => {
  const parts: string[] = [];
  if (result.skipped > 0) parts.push(`${result.skipped} already stored`);
  if (result.failed.length > 0) parts.push(`${result.failed.length} failed`);
  return parts.length > 0 ? parts.join(", ") : undefined;
};
