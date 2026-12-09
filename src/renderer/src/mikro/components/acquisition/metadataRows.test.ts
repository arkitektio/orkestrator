import { describe, expect, it } from "vitest";
import { anchorWhere, flattenMetadata, searchMetadata } from "./metadataRows";

describe("flattenMetadata", () => {
  it("gives one row per value, keyed by its path", () => {
    expect(
      flattenMetadata({
        Name: "cells.czi",
        Pixels: { SizeX: 2048, PhysicalSizeX: 0.325, Channels: [{ Name: "DAPI" }, { Name: "GFP" }] },
      }),
    ).toEqual([
      { path: "Name", value: "cells.czi" },
      { path: "Pixels.SizeX", value: "2048" },
      { path: "Pixels.PhysicalSizeX", value: "0.325" },
      { path: "Pixels.Channels[0].Name", value: "DAPI" },
      { path: "Pixels.Channels[1].Name", value: "GFP" },
    ]);
  });

  it("keeps a list of plain values as one row and drops what is empty", () => {
    expect(flattenMetadata({ shape: [1, 2, 3], note: "", none: null, empty: [], flag: false })).toEqual([
      { path: "shape", value: "1, 2, 3" },
      { path: "flag", value: "false" },
    ]);
  });

  it("reads a document sent as its JSON text", () => {
    expect(flattenMetadata('{"Modality": "CT"}')).toEqual([{ path: "Modality", value: "CT" }]);
    expect(flattenMetadata("just text")).toEqual([{ path: "value", value: "just text" }]);
    expect(flattenMetadata(null)).toEqual([]);
  });
});

describe("searchMetadata", () => {
  const rows = flattenMetadata({ Objective: { NominalMagnification: 40, LensNA: 1.3 }, Detector: { Gain: 2 } });

  it("keeps rows that hold every word, in path or value", () => {
    expect(searchMetadata(rows, "objective lensna").map((row) => row.path)).toEqual(["Objective.LensNA"]);
    expect(searchMetadata(rows, "40").map((row) => row.path)).toEqual(["Objective.NominalMagnification"]);
    expect(searchMetadata(rows, "  ")).toHaveLength(3);
  });
});

describe("anchorWhere", () => {
  it("reads the pinned coordinates, or null for the whole dataset", () => {
    expect(anchorWhere({ c: 0, t: 5 })).toBe("c 0 · t 5");
    expect(anchorWhere({})).toBeNull();
    expect(anchorWhere(null)).toBeNull();
  });
});
