import { registry, type Chunk, type CodecMetadata, type DataType } from "zarrita";
import { afterEach, describe, expect, it } from "vitest";
import { create_codec_pipeline } from "../runner/internals/codec-pipeline";
import fixtures from "./__fixtures__/fixtures.json";
import {
  nativeCodecs,
  recycleNativeCodecsIfLarge,
  resetNativeCodecsForTests,
  type NativeCodecName,
} from "./wasmCodecs";

/**
 * The fixtures are chunks written by the reference implementations
 * (`__fixtures__/generate.py`: numcodecs-python, as zarr-python writes them)
 * with real typesizes, so the shuffle and bitshuffle routines — the part of
 * this build that is SIMD — are what decodes them.
 */
const bytes = (base64: string) => new Uint8Array(Buffer.from(base64, "base64"));
const raw = (dtype: string) => bytes((fixtures.raw as Record<string, string>)[dtype]);
const cases = fixtures.cases.map((entry) => ({ ...entry, codec: entry.codec as NativeCodecName }));

const load = async () => {
  const codecs = await nativeCodecs();
  if (!codecs) throw new Error("orkcodecs.wasm did not load (run `pnpm build:zarr-codecs`)");
  return codecs;
};

afterEach(() => resetNativeCodecsForTests());

describe("native codecs (orkcodecs.wasm)", () => {
  it.each(cases.filter((entry) => entry.native))("decodes $name exactly", async ({ codec, dtype, encoded }) => {
    const codecs = await load();
    const expected = raw(dtype);
    const decoded = codecs.decode(codec, bytes(encoded));
    expect(decoded).not.toBeNull();
    expect(decoded!.byteLength).toBe(expected.byteLength);
    expect(Buffer.compare(Buffer.from(decoded!), Buffer.from(expected))).toBe(0);
  });

  it.each(cases.filter((entry) => entry.native))(
    "decodes $name straight into a shared buffer",
    async ({ codec, dtype, encoded }) => {
      const codecs = await load();
      const expected = raw(dtype);
      const out = new Uint8Array(new SharedArrayBuffer(expected.byteLength));
      expect(codecs.decode(codec, bytes(encoded), out)).toBe(out);
      expect(Buffer.compare(Buffer.from(out), Buffer.from(expected))).toBe(0);
    },
  );

  it("refuses an output buffer of the wrong size, like the patched numcodecs codecs", async () => {
    const codecs = await load();
    for (const entry of cases.filter((candidate) => candidate.native)) {
      const size = raw(entry.dtype).byteLength;
      expect(() => codecs.decode(entry.codec, bytes(entry.encoded), new Uint8Array(size + 4))).toThrow(RangeError);
      expect(() => codecs.decode(entry.codec, bytes(entry.encoded), new Uint8Array(size - 4))).toThrow(RangeError);
    }
  });

  it("hands back what it cannot decode instead of guessing", async () => {
    const codecs = await load();
    // A blosc compressor that is not in the build.
    const zlib = cases.find((entry) => !entry.native)!;
    expect(codecs.decode("blosc", bytes(zlib.encoded))).toBeNull();
    // Truncated and corrupt input: numcodecs is the one that reports those.
    for (const entry of cases.filter((candidate) => candidate.native)) {
      const good = bytes(entry.encoded);
      expect(codecs.decode(entry.codec, good.subarray(0, 9))).toBeNull();
      expect(codecs.decode(entry.codec, new Uint8Array(0))).toBeNull();
    }
    const garbage = Uint8Array.from({ length: 256 }, (_, i) => (i * 97 + 13) & 0xff);
    expect(codecs.decode("blosc", garbage)).toBeNull();
    expect(codecs.decode("zstd", garbage)).toBeNull();
  });

  it("survives many decodes without growing: every buffer is freed", async () => {
    const codecs = await load();
    const entry = cases[0];
    const input = bytes(entry.encoded);
    for (let i = 0; i < 20; i++) codecs.decode(entry.codec, input);
    const settled = codecs.memoryBytes;
    for (let i = 0; i < 500; i++) codecs.decode(entry.codec, input);
    expect(codecs.memoryBytes).toBe(settled);
  });

  it("lets go of an instance whose memory grew past the cap, and starts a fresh one", async () => {
    const first = await load();
    first.decode(cases[0].codec, bytes(cases[0].encoded));
    expect(recycleNativeCodecsIfLarge()).toBe(false);
    expect(await nativeCodecs()).toBe(first);
    // Any instance is "large" against a cap of zero.
    expect(recycleNativeCodecsIfLarge(0)).toBe(true);
    const second = await load();
    expect(second).not.toBe(first);
    expect(second.decode(cases[0].codec, bytes(cases[0].encoded))).not.toBeNull();
  });
});

describe("the codec pipeline over the native build", () => {
  const SHAPE = [6000];
  const pipeline = (dtype: string, codecs: CodecMetadata[]) =>
    create_codec_pipeline({ data_type: dtype as DataType, shape: SHAPE, codecs });
  const BYTES: CodecMetadata = { name: "bytes", configuration: { endian: "little" } };
  const config = (codec: string): CodecMetadata =>
    codec === "blosc"
      ? { name: "blosc", configuration: { cname: "lz4", clevel: 5, shuffle: 1, blocksize: 0, typesize: 2 } }
      : { name: codec, configuration: { level: 3, checksum: false } };
  const valuesOf = (chunk: Chunk<DataType>) =>
    Buffer.from(
      (chunk.data as Uint8Array).buffer as ArrayBuffer,
      (chunk.data as Uint8Array).byteOffset,
      (chunk.data as Uint8Array).byteLength,
    );

  it.each(cases)("decodes $name (native or fallback) to the reference values", async ({ codec, dtype, encoded }) => {
    const chunk = await pipeline(dtype, [BYTES, config(codec)]).decode(bytes(encoded));
    expect(Buffer.compare(valuesOf(chunk), Buffer.from(raw(dtype)))).toBe(0);
  });

  it("decodes into the caller's shared buffer on both paths", async () => {
    for (const entry of cases) {
      const size = raw(entry.dtype).byteLength;
      const out = new Uint8Array(new SharedArrayBuffer(size));
      const chunk = await pipeline(entry.dtype, [BYTES, config(entry.codec)]).decode(bytes(entry.encoded), out);
      expect((chunk.data as Uint8Array).buffer).toBe(out.buffer);
      expect(Buffer.compare(Buffer.from(out), Buffer.from(raw(entry.dtype)))).toBe(0);
    }
  });

  it("still encodes, through numcodecs, something the native build reads back", async () => {
    const source = new Uint16Array(raw("uint16").buffer.slice(0));
    const p = pipeline("uint16", [BYTES, config("blosc")]);
    const encoded = await p.encode({ data: source, shape: SHAPE, stride: [1] } as Chunk<"uint16">);
    const codecs = await load();
    const decoded = codecs.decode("blosc", encoded.slice());
    expect(Buffer.compare(Buffer.from(decoded!), Buffer.from(raw("uint16")))).toBe(0);
  });

  it("does not import numcodecs for a chunk the native build decodes", async () => {
    // The registry's blosc factory is the numcodecs import; count its calls.
    const original = registry.get("blosc")!;
    let imports = 0;
    registry.set("blosc", () => {
      imports++;
      return original();
    });
    try {
      const native = cases.find((entry) => entry.name === "blosc lz4 shuffle u16")!;
      await pipeline("uint16", [BYTES, config("blosc")]).decode(bytes(native.encoded));
      expect(imports).toBe(0);
      const zlib = cases.find((entry) => !entry.native)!;
      await pipeline("uint16", [BYTES, config("blosc")]).decode(bytes(zlib.encoded));
      expect(imports).toBe(1);
    } finally {
      registry.set("blosc", original);
    }
  });
});
