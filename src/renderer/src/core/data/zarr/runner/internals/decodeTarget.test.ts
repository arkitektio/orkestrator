import { registry, type Chunk, type CodecMetadata, type DataType } from "zarrita";
import { describe, expect, it } from "vitest";
import { create_codec_pipeline, decodedChunkByteLength } from "./codec-pipeline";
import { decodeTargetFor, edgeChunkOf, keepsOwnDtype } from "./decodeTarget";

/** The numcodecs classes as the app gets them: through zarrita's registry
 * (numcodecs is zarrita's dependency, patched — `patches/numcodecs@0.3.2.patch`). */
type RawCodec = {
  encode(data: Uint8Array): Promise<Uint8Array>;
  decode(data: Uint8Array, out?: Uint8Array): Promise<Uint8Array>;
};
const rawCodec = async (name: string, config: unknown): Promise<RawCodec> => {
  const Codec = (await registry.get(name)!()) as unknown as { fromConfig(config: unknown): RawCodec };
  return Codec.fromConfig(config);
};

const SHAPE = [4, 8, 16];
const COUNT = 4 * 8 * 16;

const ramp16 = () => Uint16Array.from({ length: COUNT }, (_, i) => (i * 131) % 65536);

const bytesOf = (data: ArrayBufferView) =>
  new Uint8Array(data.buffer, data.byteOffset, data.byteLength).slice();

const pipelineFor = (dataType: DataType, codecs: CodecMetadata[]) =>
  create_codec_pipeline({ data_type: dataType, shape: SHAPE, codecs });

const BYTES: CodecMetadata = { name: "bytes", configuration: { endian: "little" } };
const BLOSC: CodecMetadata = {
  name: "blosc",
  configuration: { cname: "lz4", clevel: 5, shuffle: 1, blocksize: 0, typesize: 2 },
};
const ZSTD: CodecMetadata = { name: "zstd", configuration: { level: 3, checksum: false } };

const targetFor = (dataType: DataType, fidelity: "default" | "raw16" | "exact" = "raw16") =>
  decodeTargetFor({
    dataType,
    chunkShape: SHAPE,
    textureFidelity: fidelity,
    useSharedArrayBuffer: true,
    isEdgeChunk: false,
  });

describe("decode target", () => {
  it("is a shared buffer of the chunk's byte length when the chunk keeps its dtype", () => {
    const target = targetFor("uint16");
    expect(target?.buffer).toBeInstanceOf(SharedArrayBuffer);
    expect(target?.byteLength).toBe(decodedChunkByteLength("uint16", SHAPE));
    expect(targetFor("uint8", "default")?.byteLength).toBe(COUNT);
    expect(targetFor("float32", "default")?.byteLength).toBe(COUNT * 4);
    expect(targetFor("int64", "exact")?.byteLength).toBe(COUNT * 8);
  });

  it("is withheld when the chunk is widened, cut down, or not shared", () => {
    // Widened to float32 afterwards: a shared buffer here would be thrown away.
    expect(targetFor("uint16", "default")).toBeUndefined();
    expect(targetFor("int16", "raw16")).toBeUndefined();
    expect(keepsOwnDtype("uint16", "default")).toBe(false);
    const base = { dataType: "uint16" as DataType, chunkShape: SHAPE, textureFidelity: "raw16" as const };
    expect(decodeTargetFor({ ...base, useSharedArrayBuffer: true, isEdgeChunk: true })).toBeUndefined();
    expect(decodeTargetFor({ ...base, useSharedArrayBuffer: false, isEdgeChunk: false })).toBeUndefined();
    expect(decodedChunkByteLength("string" as DataType, SHAPE)).toBeNull();
  });
});

describe("codec pipeline decode(bytes, out)", () => {
  it.each([
    ["blosc", [BYTES, BLOSC]],
    ["zstd", [BYTES, ZSTD]],
  ] as const)("%s decodes straight into the shared target", async (_name, codecs) => {
    const source = ramp16();
    const pipeline = pipelineFor("uint16", [...codecs]);
    const encoded = await pipeline.encode({ data: source, shape: SHAPE, stride: [128, 16, 1] } as Chunk<"uint16">);

    const target = targetFor("uint16")!;
    const chunk = await pipeline.decode(encoded.slice(), target);
    // The chunk IS the target: nothing is left to copy into a shared buffer.
    expect((chunk.data as Uint16Array).buffer).toBe(target.buffer);
    expect(Array.from(chunk.data as Uint16Array)).toEqual(Array.from(source));

    // And it is what the ordinary decode produces.
    const plain = await pipeline.decode(encoded.slice());
    expect((plain.data as Uint16Array).buffer).not.toBeInstanceOf(SharedArrayBuffer);
    expect(Array.from(plain.data as Uint16Array)).toEqual(Array.from(source));
  });

  it("the patched codecs refuse a target of the wrong size instead of filling it partly", async () => {
    const raw = bytesOf(ramp16());
    for (const codec of [
      await rawCodec("blosc", BLOSC.configuration),
      await rawCodec("zstd", ZSTD.configuration),
    ]) {
      const encoded = await codec.encode(raw);
      const exact = new Uint8Array(new SharedArrayBuffer(raw.byteLength));
      expect(await codec.decode(encoded, exact)).toBe(exact);
      expect(Array.from(exact)).toEqual(Array.from(raw));
      await expect(codec.decode(encoded, new Uint8Array(raw.byteLength + 2))).rejects.toThrow(RangeError);
      await expect(codec.decode(encoded, new Uint8Array(raw.byteLength - 2))).rejects.toThrow(RangeError);
    }
  });

  it("falls back to an ordinary decode when the stored chunk is not the promised size", async () => {
    // A writer that stored fewer elements than the chunk shape says.
    const short = ramp16().subarray(0, COUNT / 2);
    const encoded = await (await rawCodec("blosc", BLOSC.configuration)).encode(bytesOf(short));
    const target = targetFor("uint16")!;
    const chunk = await pipelineFor("uint16", [BYTES, BLOSC]).decode(encoded, target);
    expect((chunk.data as Uint16Array).buffer).not.toBe(target.buffer);
    expect((chunk.data as Uint16Array).length).toBe(COUNT / 2);
  });

  it("ignores the target for a pipeline with nothing to decompress", async () => {
    const source = ramp16();
    const target = targetFor("uint16")!;
    const chunk = await pipelineFor("uint16", [BYTES]).decode(bytesOf(source), target);
    expect((chunk.data as Uint16Array).buffer).not.toBe(target.buffer);
    expect(Array.from(chunk.data as Uint16Array)).toEqual(Array.from(source));
  });
});

describe("edgeChunkOf", () => {
  const full = { data: ramp16(), shape: SHAPE, stride: [128, 16, 1] } as Chunk<"uint16">;

  it("cuts the stored chunk down to its corner, in C order", () => {
    const corner = edgeChunkOf(full, [3, 5, 7], false);
    expect(corner.shape).toEqual([3, 5, 7]);
    expect(corner.stride).toEqual([35, 7, 1]);
    const out = corner.data as Uint16Array;
    expect(out.length).toBe(3 * 5 * 7);
    for (let z = 0; z < 3; z++)
      for (let y = 0; y < 5; y++)
        for (let x = 0; x < 7; x++)
          expect(out[(z * 5 + y) * 7 + x]).toBe(full.data[(z * 8 + y) * 16 + x]);
    expect(out.buffer).not.toBeInstanceOf(SharedArrayBuffer);
  });

  it("puts the corner in a shared buffer when asked, and keeps the dtype", () => {
    const corner = edgeChunkOf(full, [4, 8, 3], true);
    expect(corner.data).toBeInstanceOf(Uint16Array);
    expect((corner.data as Uint16Array).buffer).toBeInstanceOf(SharedArrayBuffer);
    expect((corner.data as Uint16Array)[3]).toBe(full.data[16]);
  });

  it("leaves a chunk alone that needs no cut", () => {
    expect(edgeChunkOf(full, undefined, true)).toBe(full);
    expect(edgeChunkOf(full, [8, 4, 16], true).data).toBe(full.data);
    expect(edgeChunkOf(full, [8, 4, 16], true).shape).toEqual([8, 4, 16]);
  });
});
