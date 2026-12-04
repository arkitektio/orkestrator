import { describe, expect, it, vi } from "vitest";
import type { DroppedFolderTree } from "@/core/datalayer/upload/dropped";
import { noteOf, refusalOf, runPool, splitRel, uploadFolderTree, type TreeFile } from "./folderTreeUpload";

const file = (folder: string, name: string, size = 10): TreeFile => ({
  path: `/drop/${folder ? `${folder}/` : ""}${name}`,
  name,
  folder,
  size,
});

const tree = (overrides: Partial<DroppedFolderTree> = {}): DroppedFolderTree => ({
  name: "Experiment",
  folders: ["day1", "day1/deep", "day2"],
  files: [file("", "notes.txt"), file("day1", "a.tif"), file("day1/deep", "b.tif"), file("day2", "c.tif")],
  multiFile: [],
  ignored: 0,
  ...overrides,
});

/** A mikro of folders keyed by "parent/name": the merge looks names up here. */
const folderStore = (existing: Record<string, string> = {}) => {
  const folders = new Map(Object.entries(existing));
  let made = 0;
  const folder = vi.fn(async (parent: string | null, name: string) => {
    const key = `${parent ?? "-"}/${name}`;
    const found = folders.get(key);
    if (found) return found;
    const id = `new${++made}`;
    folders.set(key, id);
    return id;
  });
  return { folder, folders };
};

describe("rebuilding a dropped folder", () => {
  it("makes every folder under its parent before any file goes up", async () => {
    const { folder } = folderStore();
    const order: string[] = [];
    folder.mockImplementation(async (parent, name) => {
      order.push(`folder ${name}`);
      return `${parent ?? "-"}>${name}`;
    });
    const sent: [string, string][] = [];

    const result = await uploadFolderTree(tree(), "target", {
      folder,
      file: async (f, into) => {
        order.push(`file ${f.name}`);
        sent.push([f.name, into]);
        return "uploaded";
      },
    });

    expect(order.slice(0, 4)).toEqual(["folder Experiment", "folder day1", "folder deep", "folder day2"]);
    expect(folder).toHaveBeenCalledWith("target", "Experiment");
    expect(folder).toHaveBeenCalledWith("target>Experiment>day1", "deep");
    expect(sent).toEqual(
      expect.arrayContaining([
        ["notes.txt", "target>Experiment"],
        ["b.tif", "target>Experiment>day1>deep"],
        ["c.tif", "target>Experiment>day2"],
      ]),
    );
    expect(result).toMatchObject({ root: { id: "target>Experiment", name: "Experiment" }, uploaded: 4, skipped: 0 });
  });

  it("merges into folders that already exist", async () => {
    const { folder } = folderStore({ "-/Experiment": "old-root", "old-root/day1": "old-day1" });
    const result = await uploadFolderTree(tree(), null, { folder, file: async () => "uploaded" });

    expect(result.root.id).toBe("old-root");
    expect(folder).toHaveBeenCalledWith("old-day1", "deep");
    expect(folder).toHaveBeenCalledWith("old-root", "day2");
  });

  it("counts skipped copies and keeps going past a failed file", async () => {
    const { folder } = folderStore();
    const boom = new Error("store refused");
    const result = await uploadFolderTree(tree(), null, {
      folder,
      file: async (f) => {
        if (f.name === "a.tif") throw boom;
        return f.name === "c.tif" ? "skipped" : "uploaded";
      },
    });

    expect(result.uploaded).toBe(2);
    expect(result.skipped).toBe(1);
    expect(result.failed).toEqual([{ file: expect.objectContaining({ name: "a.tif" }), error: boom }]);
    expect(noteOf(result)).toBe("1 already stored, 1 failed");
  });

  it("stops on a cancel instead of counting it as a failure", async () => {
    const { folder } = folderStore();
    const controller = new AbortController();
    const started: string[] = [];
    const run = uploadFolderTree(tree(), null, {
      folder,
      concurrency: 1,
      signal: controller.signal,
      file: async (f) => {
        started.push(f.name);
        controller.abort();
        throw new DOMException("Aborted", "AbortError");
      },
    });

    await expect(run).rejects.toMatchObject({ name: "AbortError" });
    expect(started).toEqual(["notes.txt"]);
  });

  it("reports bytes over the whole tree, a finished file counting in full", async () => {
    const { folder } = folderStore();
    const progress: [number, number][] = [];
    await uploadFolderTree(tree({ folders: [], files: [file("", "a", 100), file("", "b", 50)] }), null, {
      folder,
      concurrency: 1,
      onProgress: (loaded, total) => progress.push([loaded, total]),
      file: async (f, _into, onLoaded) => {
        onLoaded(f.size / 2);
        return "uploaded";
      },
    });

    expect(progress).toEqual([
      [50, 150],
      [100, 150],
      [125, 150],
      [150, 150],
    ]);
  });
});

describe("helpers", () => {
  it("splits a relative path into its folder and name", () => {
    expect(splitRel("a")).toEqual(["", "a"]);
    expect(splitRel("a/b/c")).toEqual(["a/b", "c"]);
  });

  it("refuses a tree holding multi-file formats, naming them", () => {
    expect(refusalOf(tree())).toBeUndefined();
    expect(refusalOf(tree({ multiFile: [{ rel: "", format: "Zarr" }] }))).toContain("Experiment (Zarr)");
    const many = tree({
      multiFile: ["a", "b", "c", "d", "e"].map((rel) => ({ rel, format: "N5" })),
    });
    expect(refusalOf(many)).toContain("and 2 more");
  });

  it("keeps at most `limit` tasks in flight", async () => {
    let running = 0;
    let peak = 0;
    await runPool([1, 2, 3, 4, 5, 6], 2, async () => {
      running += 1;
      peak = Math.max(peak, running);
      await new Promise((resolve) => setTimeout(resolve, 1));
      running -= 1;
    });
    expect(peak).toBe(2);
  });
});
