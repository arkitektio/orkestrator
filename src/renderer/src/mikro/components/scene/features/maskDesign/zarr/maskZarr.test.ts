import { describe, expect, it } from "vitest";
import * as zarr from "zarrita";

import { create_codec_pipeline } from "@/core/data/zarr/runner/internals/codec-pipeline";
import { chunkGridShape, chunkLength, isAllZero, zarrChunkPath } from "../grid/chunks";
import { MASK_CODECS, ZARR_JSON, encodeMaskChunk, encodeZarrJson, maskArrayMetadata } from "./maskZarr";

/**
 * The writer is only right if the readers agree: zarrita (what opens a store)
 * and our own codec pipeline (what the scene's codec worker decodes with).
 */
describe("mask zarr writer", () => {
  it("decodes through the scene's codec pipeline", async () => {
    const chunks = [4, 8, 8];
    const buffer = new Uint32Array(chunkLength(chunks));
    buffer.fill(3, 10, 40);
    buffer[100] = 2 ** 24 + 1;
    const bytes = await encodeMaskChunk(buffer);
    expect(bytes.byteLength).toBeLessThan(buffer.byteLength);

    const pipeline = create_codec_pipeline({ data_type: "uint32", shape: chunks, codecs: MASK_CODECS } as never);
    const decoded = (await pipeline.decode(bytes)) as { data: Uint32Array; shape: number[] };
    expect(decoded.shape).toEqual(chunks);
    expect(Array.from(decoded.data)).toEqual(Array.from(buffer));
  });

  it("opens with zarrita, and an unwritten chunk reads as background", async () => {
    const shape = [3, 10, 10];
    const chunks = [1, 4, 4];
    const files = new Map<string, Uint8Array>();
    files.set(
      ZARR_JSON,
      encodeZarrJson(maskArrayMetadata({ shape, chunks, dimensionNames: ["z", "y", "x"] })),
    );

    // Only chunk (1, 2, 0) holds anything: voxels y 8..9, x 0..3 of z = 1, edge-padded.
    const painted = new Uint32Array(chunkLength(chunks));
    for (let y = 0; y < 2; y++) for (let x = 0; x < 4; x++) painted[y * 4 + x] = 42;
    const empty = new Uint32Array(chunkLength(chunks));
    expect(isAllZero(empty)).toBe(true);
    files.set(zarrChunkPath([1, 2, 0]), await encodeMaskChunk(painted));
    expect(chunkGridShape(shape, chunks)).toEqual([3, 3, 3]);

    const store = { get: async (key: string) => files.get(key.replace(/^\//, "")) };
    const array = await zarr.open.v3(zarr.root(store), { kind: "array" });
    expect(array.shape).toEqual(shape);
    expect(array.dtype).toBe("uint32");

    const all = await zarr.get(array);
    const data = all.data as Uint32Array;
    const at = (z: number, y: number, x: number) => data[z * 100 + y * 10 + x];
    expect(at(1, 8, 0)).toBe(42);
    expect(at(1, 9, 3)).toBe(42);
    expect(at(1, 9, 4)).toBe(0);
    expect(at(0, 8, 0)).toBe(0);
    let set = 0;
    for (const value of data) if (value !== 0) set++;
    expect(set).toBe(8);
  });

  it("refuses metadata whose ranks disagree", () => {
    expect(() => maskArrayMetadata({ shape: [2, 2], chunks: [2], dimensionNames: ["y", "x"] })).toThrow();
  });
});
