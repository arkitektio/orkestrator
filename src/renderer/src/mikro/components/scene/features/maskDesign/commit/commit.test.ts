// @vitest-environment jsdom
// (importing the generated `graphql.ts` documents pulls in the Apollo hooks
// barrel, which touches `window` on load)
import { beforeEach, describe, expect, it, vi } from "vitest";

const awsFetch = vi.fn();

vi.mock("aws4fetch", () => ({
  AwsClient: class {
    constructor(readonly options: unknown) {}
    fetch = awsFetch;
  },
}));

import { FinishZarrUploadDocument, RequestZarrUploadDocument } from "@/mikro/api/graphql";
import type { MikroClient } from "@/core/data/zarr/store/types";
import { maskGridFromImage } from "../grid/maskGrid";
import { ZARR_JSON } from "../zarr/maskZarr";
import { maskDatasetInput, maskSourceOf } from "./maskDatasetInput";
import { ZarrUploadError, uploadZarrArray } from "./uploadZarr";

const GRANT = {
  accessKey: "AK",
  secretKey: "SK",
  sessionToken: "TOKEN",
  path: "zarr/abc",
  key: "zarr/abc/",
  bucket: "zarr",
  expiresIn: 3600,
  maxBytes: 1_000_000,
  store: "store-1",
};

const makeClient = (grant: unknown) => {
  const calls: { mutation: unknown; variables: unknown }[] = [];
  const client = {
    mutate: vi.fn(async ({ mutation, variables }) => {
      calls.push({ mutation, variables });
      if (mutation === RequestZarrUploadDocument) return { data: { requestZarrUpload: grant } };
      if (mutation === FinishZarrUploadDocument) return { data: { finishZarrUpload: { id: "store-1" } } };
      throw new Error("unexpected mutation");
    }),
  } as unknown as MikroClient;
  return { client, calls };
};

const files = () =>
  new Map<string, Uint8Array>([
    [ZARR_JSON, new Uint8Array(3)],
    ["c/0/1", new Uint8Array(10)],
    ["c/2/0", new Uint8Array(12)],
  ]);

beforeEach(() => {
  awsFetch.mockReset();
  awsFetch.mockResolvedValue({ ok: true, status: 200, statusText: "OK" });
});

describe("uploadZarrArray", () => {
  it("puts every chunk under the grant's prefix, zarr.json last, then finishes", async () => {
    const { client, calls } = makeClient({ ...GRANT, region: "us-east-1" });
    const id = await uploadZarrArray(client, "https://dl/", files(), { shape: [8, 8], chunks: [4, 4] });
    expect(id).toBe("store-1");

    const urls = awsFetch.mock.calls.map(([url]) => url as string);
    expect(urls).toHaveLength(3);
    expect(urls[2]).toBe("https://dl/zarr/zarr/abc/zarr.json");
    expect(urls.slice(0, 2).sort()).toEqual(["https://dl/zarr/zarr/abc/c/0/1", "https://dl/zarr/zarr/abc/c/2/0"]);
    expect(calls[0].variables).toEqual({ input: { shape: [8, 8], chunks: [4, 4], version: "3" } });
    expect(calls[1]).toMatchObject({ mutation: FinishZarrUploadDocument, variables: { input: { storeId: "store-1", valid: true } } });
  });

  it("refuses to sign without a region, before writing anything", async () => {
    const { client, calls } = makeClient(GRANT);
    await expect(uploadZarrArray(client, "https://dl", files(), { shape: [8, 8], chunks: [4, 4] })).rejects.toBeInstanceOf(
      ZarrUploadError,
    );
    expect(awsFetch).not.toHaveBeenCalled();
    expect(calls.some((call) => call.mutation === FinishZarrUploadDocument)).toBe(false);
  });

  it("does not finish when a chunk fails", async () => {
    const { client, calls } = makeClient({ ...GRANT, region: "us-east-1" });
    awsFetch.mockResolvedValueOnce({ ok: false, status: 403, statusText: "Forbidden" });
    await expect(uploadZarrArray(client, "https://dl", files(), { shape: [8, 8], chunks: [4, 4] })).rejects.toThrow(/403/);
    expect(calls.some((call) => call.mutation === FinishZarrUploadDocument)).toBe(false);
  });
});

describe("maskDatasetInput", () => {
  it("states what mikro's dry run accepted", () => {
    const grid = maskGridFromImage({
      axes: [
        { name: "t", type: "TIME" },
        { name: "c", type: "CHANNEL" },
        { name: "z", type: "SPACE" },
        { name: "y", type: "SPACE" },
        { name: "x", type: "SPACE" },
      ],
      levelShapes: [
        [3, 2, 5, 37, 37],
        [3, 2, 5, 19, 19],
        [3, 2, 5, 10, 10],
      ],
      chunks: [1, 1, 8, 64, 64],
    });
    const lens = { id: "7", slices: [{ axis: "c" }], dataset: { id: "5" } };
    const image = maskSourceOf(lens, grid);
    expect(maskDatasetInput({ grid, levelStores: ["s0", "s1", "s2"], image })).toEqual({
      key: "mask",
      data: "s0",
      axes: [
        { name: "t", type: "TIME" },
        { name: "z", type: "SPACE" },
        { name: "y", type: "SPACE" },
        { name: "x", type: "SPACE" },
      ],
      scales: [
        { level: 1, array: "s1", scaleMethod: "MODE", scale: [1, 1, 2, 2], translation: [0, 0, 0.5, 0.5] },
        { level: 2, array: "s2", scaleMethod: "MODE", scale: [1, 1, 4, 4], translation: [0, 0, 1.5, 1.5] },
      ],
      anchors: [{ axisAnchors: [], segmentation: { kind: "INSTANCE" } }],
      judgedFrom: [
        {
          kind: "LENS",
          lens: "7",
          role: "traced_on",
          valueRelation: "CATEGORIZED",
          transform: {
            kind: "BY_DIMENSION",
            parts: [{ kind: "IDENTITY", inputAxes: ["t", "z", "y", "x"], outputAxes: ["t", "z", "y", "x"] }],
          },
        },
      ],
    });
    expect(() => maskDatasetInput({ grid, levelStores: ["s0"], image })).toThrow(/3 levels/);
    // Cutting an axis the mask keeps, the lens has another origin than the mask.
    expect(maskSourceOf({ ...lens, slices: [{ axis: "c" }, { axis: "y" }] }, grid)).toEqual({
      kind: "DATASET",
      dataset: "5",
      role: "traced_on",
    });
  });
});
