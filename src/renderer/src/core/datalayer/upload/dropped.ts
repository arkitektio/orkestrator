/**
 * Telling dropped files from dropped folders.
 *
 * The browser hands a directory over as an empty `File`, so the drop alone
 * cannot say which is which: main reads the paths (`window.api.scanDropped`)
 * and answers with each folder's whole tree. Outside Electron, or when the
 * question fails, every entry counts as a file, as before.
 */

type DroppedEntry = Awaited<ReturnType<Window["api"]["scanDropped"]>>[number];

/** A dropped folder's tree: folders parents first, files with their folder, multi-file formats found. */
export type DroppedFolderTree = Extract<DroppedEntry, { kind: "folder" }>["tree"];

export type DroppedFolder = {
  /** The drop's own `File` for the folder: its name is the folder's. */
  file: File;
  tree: DroppedFolderTree;
};

export type SplitDrop = {
  files: File[];
  folders: DroppedFolder[];
};

export const splitDrop = async (files: File[]): Promise<SplitDrop> => {
  const api = typeof window !== "undefined" ? window.api : undefined;
  if (!api?.scanDropped || !api.getFilePath || files.length === 0) {
    return { files, folders: [] };
  }
  let entries: DroppedEntry[];
  try {
    entries = await api.scanDropped({ paths: files.map((file) => api.getFilePath(file)) });
  } catch (error) {
    console.warn("Could not tell dropped folders from files; treating every entry as a file.", error);
    return { files, folders: [] };
  }

  const split: SplitDrop = { files: [], folders: [] };
  files.forEach((file, index) => {
    const entry = entries[index];
    if (!entry || entry.kind === "file") split.files.push(file);
    else if (entry.kind === "folder") split.folders.push({ file, tree: entry.tree });
    else console.warn(`Left out ${file.name}: it is neither a file nor a folder that can be read.`);
  });
  return split;
};
