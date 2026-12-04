import { lstat, readdir } from "fs/promises";
import path from "path";

/**
 * What a drop from the OS holds, read where the files are: the renderer only
 * sees a directory as an empty `File`, so it asks here (`upload:scanDropped`)
 * with the paths `webUtils.getPathForFile` gave it.
 *
 * A folder comes back as its whole tree, ready to be rebuilt in mikro: folders
 * parents first, every file with the folder it sits in. Nothing is uploaded or
 * created here.
 */

/** One file of a dropped folder. `folder` is its directory, relative to the root ("" = the root itself). */
export type FolderTreeFile = {
  path: string;
  name: string;
  folder: string;
  size: number;
};

/** Something in the tree that is one dataset spread over many files, which an upload would tear apart. */
export type MultiFileFormat = {
  /** Relative to the dropped folder ("" = the dropped folder itself). */
  rel: string;
  format: string;
};

export type FolderTree = {
  /** The dropped folder's own name. */
  name: string;
  /** Every folder below the root, relative and "/"-separated, each after its parent. */
  folders: string[];
  files: FolderTreeFile[];
  /** Multi-file formats found in the tree: a tree holding any is not uploaded. */
  multiFile: MultiFileFormat[];
  /** Left out: system clutter (.DS_Store, Thumbs.db, dotfiles) and links. */
  ignored: number;
};

export type DroppedEntry =
  | { kind: "file"; path: string }
  | { kind: "folder"; path: string; tree: FolderTree }
  /** Gone, unreadable, or neither a file nor a folder (a socket, a link). */
  | { kind: "other"; path: string };

const CLUTTER = new Set(["thumbs.db", "desktop.ini", "ehthumbs.db"]);

/** Files an OS or an editor leaves behind, never data: hidden files, Finder and Explorer metadata. */
export const isClutter = (name: string) => name.startsWith(".") || CLUTTER.has(name.toLowerCase());

/** Directory suffixes that ARE a dataset: their contents are chunks, not files of their own. */
const DATASET_DIRS: [string, string][] = [
  [".zarr", "Zarr"],
  [".n5", "N5"],
];

/**
 * Markers that make any directory a Zarr store, whatever its name. N5's
 * `attributes.json` is not one: plenty of acquisition folders hold a file of
 * that name, so N5 is known by its `.n5` suffix alone.
 */
const STORE_MARKERS: [string, string][] = [
  [".zgroup", "Zarr"],
  [".zarray", "Zarr"],
  [".zattrs", "Zarr"],
  ["zarr.json", "Zarr"],
];

/**
 * Single files whose pixels live in a sibling directory: Olympus VSI keeps
 * them in `_<stem>_/`, 3DHISTECH MIRAX in `<stem>/`.
 */
const COMPANION_DIRS: [string, string, (stem: string) => string][] = [
  [".vsi", "Olympus VSI", (stem) => `_${stem}_`],
  [".mrxs", "MIRAX", (stem) => stem],
];

/** Files that only point at others: the dataset is the set they name. */
const POINTER_FILES: [string, string][] = [
  [".companion.ome", "OME-TIFF companion"],
];

/** The multi-file format a directory itself is, from its name and the names in it. */
export const directoryFormat = (dirName: string, childNames: string[]): string | undefined => {
  const lower = dirName.toLowerCase();
  for (const [suffix, format] of DATASET_DIRS) if (lower.endsWith(suffix)) return format;
  const children = new Set(childNames);
  for (const [marker, format] of STORE_MARKERS) if (children.has(marker)) return format;
  return undefined;
};

/** Multi-file formats among one directory's entries: the companion pairs and pointer files. */
export const companionFormats = (
  files: string[],
  dirs: string[],
): { name: string; format: string }[] => {
  const found: { name: string; format: string }[] = [];
  const dirSet = new Set(dirs);
  for (const file of files) {
    const lower = file.toLowerCase();
    for (const [ext, format, companion] of COMPANION_DIRS) {
      if (!lower.endsWith(ext)) continue;
      if (dirSet.has(companion(file.slice(0, -ext.length)))) found.push({ name: file, format });
    }
    for (const [ext, format] of POINTER_FILES) {
      if (lower.endsWith(ext)) found.push({ name: file, format });
    }
  }
  return found;
};

const join = (rel: string, name: string) => (rel ? `${rel}/${name}` : name);

/**
 * Walk a directory into a `FolderTree`. Links are never followed (a loop, or
 * a folder outside what was dropped). A directory that is itself a
 * multi-file format is not descended into: the whole of it is the finding.
 */
export const scanFolder = async (root: string): Promise<FolderTree> => {
  const tree: FolderTree = { name: path.basename(root), folders: [], files: [], multiFile: [], ignored: 0 };

  const walk = async (dir: string, rel: string) => {
    const entries = await readdir(dir, { withFileTypes: true });
    const format = directoryFormat(path.basename(dir), entries.map((entry) => entry.name));
    if (format) {
      tree.multiFile.push({ rel, format });
      return;
    }

    const files: string[] = [];
    const dirs: string[] = [];
    for (const entry of entries) {
      if (isClutter(entry.name) || entry.isSymbolicLink()) {
        tree.ignored += 1;
      } else if (entry.isDirectory()) {
        dirs.push(entry.name);
      } else if (entry.isFile()) {
        files.push(entry.name);
      } else {
        tree.ignored += 1;
      }
    }
    for (const found of companionFormats(files, dirs)) {
      tree.multiFile.push({ rel: join(rel, found.name), format: found.format });
    }

    files.sort((a, b) => a.localeCompare(b));
    for (const name of files) {
      const filePath = path.join(dir, name);
      const stats = await lstat(filePath);
      tree.files.push({ path: filePath, name, folder: rel, size: stats.size });
    }

    dirs.sort((a, b) => a.localeCompare(b));
    for (const name of dirs) {
      const childRel = join(rel, name);
      tree.folders.push(childRel);
      await walk(path.join(dir, name), childRel);
    }
  };

  await walk(root, "");
  return tree;
};

/** What each dropped path is; a folder with its tree. */
export const scanDropped = async (paths: string[]): Promise<DroppedEntry[]> =>
  Promise.all(
    paths.map(async (p): Promise<DroppedEntry> => {
      try {
        const stats = await lstat(p);
        if (stats.isFile()) return { kind: "file", path: p };
        if (stats.isDirectory()) return { kind: "folder", path: p, tree: await scanFolder(p) };
      } catch (error) {
        console.warn(`Could not read the dropped path ${p}`, error);
      }
      return { kind: "other", path: p };
    }),
  );
