import { mkdir, mkdtemp, rm, symlink, writeFile } from "fs/promises";
import { tmpdir } from "os";
import { join } from "path";
import { afterAll, describe, expect, it } from "vitest";
import { companionFormats, directoryFormat, scanDropped, scanFolder } from "./folderTree";

const dirs: string[] = [];
const tempDir = async () => {
  const dir = await mkdtemp(join(tmpdir(), "folder-tree-"));
  dirs.push(dir);
  return dir;
};
afterAll(async () => {
  await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true })));
});

/** Lay out files ("a/b.txt" → contents) under a fresh directory named `name`. */
const layout = async (name: string, files: Record<string, string>) => {
  const root = join(await tempDir(), name);
  await mkdir(root);
  for (const [rel, contents] of Object.entries(files)) {
    const target = join(root, ...rel.split("/"));
    if (rel.endsWith("/")) {
      await mkdir(target, { recursive: true });
      continue;
    }
    await mkdir(join(target, ".."), { recursive: true });
    await writeFile(target, contents);
  }
  return root;
};

describe("scanning a dropped folder", () => {
  it("lists folders parents first and files with their folder", async () => {
    const root = await layout("Experiment", {
      "notes.txt": "hi",
      "day1/a.tif": "aaaa",
      "day1/deep/b.tif": "bb",
      "day2/c.tif": "c",
      "empty/": "",
    });
    const tree = await scanFolder(root);

    expect(tree.name).toBe("Experiment");
    expect(tree.folders).toEqual(["day1", "day1/deep", "day2", "empty"]);
    expect(tree.files.map((f) => [f.folder, f.name, f.size])).toEqual([
      ["", "notes.txt", 2],
      ["day1", "a.tif", 4],
      ["day1/deep", "b.tif", 2],
      ["day2", "c.tif", 1],
    ]);
    expect(tree.files[1].path).toBe(join(root, "day1", "a.tif"));
    expect(tree.multiFile).toEqual([]);
  });

  it("leaves out clutter and links", async () => {
    const root = await layout("Data", {
      "a.tif": "a",
      ".DS_Store": "x",
      "Thumbs.db": "x",
      "._a.tif": "x",
      ".hidden/b.tif": "b",
    });
    await symlink(join(root, "a.tif"), join(root, "link.tif"));
    const tree = await scanFolder(root);

    expect(tree.files.map((f) => f.name)).toEqual(["a.tif"]);
    expect(tree.folders).toEqual([]);
    expect(tree.ignored).toBe(5);
  });

  it("finds multi-file formats anywhere in the tree", async () => {
    const root = await layout("Run", {
      "plain.tif": "p",
      "img.ome.zarr/0/0": "chunk",
      "store/.zgroup": "{}",
      "slides/s1.vsi": "v",
      "slides/_s1_/stack1/frame.ets": "e",
      "series/set.companion.ome": "<OME/>",
    });
    const tree = await scanFolder(root);

    expect(tree.multiFile).toEqual(
      expect.arrayContaining([
        { rel: "img.ome.zarr", format: "Zarr" },
        { rel: "store", format: "Zarr" },
        { rel: "slides/s1.vsi", format: "Olympus VSI" },
        { rel: "series/set.companion.ome", format: "OME-TIFF companion" },
      ]),
    );
    // A store is the finding as a whole: its chunks are never listed.
    expect(tree.files.some((f) => f.folder.startsWith("img.ome.zarr"))).toBe(false);
  });

  it("calls a dropped store itself a multi-file format", async () => {
    const root = await layout("cells.zarr", { ".zattrs": "{}", "0/.zarray": "{}" });
    expect((await scanFolder(root)).multiFile).toEqual([{ rel: "", format: "Zarr" }]);
  });
});

describe("telling dropped paths apart", () => {
  it("says which are files, which folders, which neither", async () => {
    const root = await layout("Mixed", { "one.tif": "1", "sub/two.tif": "2" });
    const [file, folder, missing] = await scanDropped([
      join(root, "one.tif"),
      join(root, "sub"),
      join(root, "nope"),
    ]);

    expect(file).toEqual({ kind: "file", path: join(root, "one.tif") });
    expect(folder.kind).toBe("folder");
    expect(folder.kind === "folder" && folder.tree.files.map((f) => f.name)).toEqual(["two.tif"]);
    expect(missing).toEqual({ kind: "other", path: join(root, "nope") });
  });
});

describe("format rules", () => {
  it("knows stores by suffix and by marker", () => {
    expect(directoryFormat("a.N5", [])).toBe("N5");
    expect(directoryFormat("plain", ["zarr.json"])).toBe("Zarr");
    expect(directoryFormat("plain", ["a.tif"])).toBeUndefined();
    // A generic name: an ordinary acquisition folder may hold one.
    expect(directoryFormat("plain", ["attributes.json", "a.tif"])).toBeUndefined();
  });

  it("pairs a VSI or MIRAX file only with its own companion directory", () => {
    expect(companionFormats(["a.vsi", "b.vsi", "c.mrxs"], ["_a_", "c"])).toEqual([
      { name: "a.vsi", format: "Olympus VSI" },
      { name: "c.mrxs", format: "MIRAX" },
    ]);
  });
});
