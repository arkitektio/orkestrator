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

/** The fixture's raw bytes as the typed array of its dtype ("uint32big" is uint32). */
const typedRaw = (dtype: string) => {
  const data = raw(dtype);
  const buffer = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
  const name = dtype.replace("big", "");
  const Ctr = {
    int8: Int8Array,
    uint8: Uint8Array,
    int16: Int16Array,
    uint16: Uint16Array,
    int32: Int32Array,
    uint32: Uint32Array,
    float32: Float32Array,
    float64: Float64Array,
  }[name]!;
  return { name, values: new Ctr(buffer) };
};
const WIDENED = new Set(["int8", "int16", "uint16", "int32", "uint32", "float64"]);

describe("decode-and-widen (decodeWidened)", () => {
  const widenable = cases.filter((entry) => entry.native && WIDENED.has(typedRaw(entry.dtype).name));

  it("covers every dtype the build widens", () => {
    expect(new Set(widenable.map((entry) => typedRaw(entry.dtype).name))).toEqual(WIDENED);
  });

  it.each(widenable)("widens $name exactly as Float32Array.set does", async ({ codec, dtype, encoded }) => {
    const codecs = await load();
    const { name, values } = typedRaw(dtype);
    const expected = new Float32Array(values.length);
    expected.set(values);
    for (const out of [
      new Float32Array(values.length),
      new Float32Array(new SharedArrayBuffer(values.length * 4)),
    ]) {
      expect(codecs.decodeWidened(codec, bytes(encoded), name, out)).toBe(true);
      expect(Buffer.compare(Buffer.from(out.buffer as ArrayBuffer), Buffer.from(expected.buffer))).toBe(0);
    }
  });

  it("leaves the buffer alone for what it does not widen", async () => {
    const codecs = await load();
    const u16 = cases.find((entry) => entry.name === "blosc lz4 shuffle u16")!;
    const out = new Float32Array(6000).fill(7);
    // A dtype outside the table, and a compressor outside the build.
    expect(codecs.decodeWidened("blosc", bytes(u16.encoded), "int64", out)).toBe(false);
    const zlib = cases.find((entry) => !entry.native)!;
    expect(codecs.decodeWidened("blosc", bytes(zlib.encoded), "uint16", out)).toBe(false);
    expect(out.every((value) => value === 7)).toBe(true);
    // The wrong element count is the caller's mistake, said loudly.
    expect(() => codecs.decodeWidened("blosc", bytes(u16.encoded), "uint16", new Float32Array(5999))).toThrow(RangeError);
  });

  it("frees its buffers", async () => {
    const codecs = await load();
    const entry = widenable[0];
    const out = new Float32Array(6000);
    for (let i = 0; i < 20; i++) codecs.decodeWidened(entry.codec, bytes(entry.encoded), typedRaw(entry.dtype).name, out);
    const settled = codecs.memoryBytes;
    for (let i = 0; i < 300; i++) codecs.decodeWidened(entry.codec, bytes(entry.encoded), typedRaw(entry.dtype).name, out);
    expect(codecs.memoryBytes).toBe(settled);
  });
});

describe("the pipeline's decodeWidened", () => {
  const BYTES_LE: CodecMetadata = { name: "bytes", configuration: { endian: "little" } };
  const stage = (codec: string): CodecMetadata =>
    codec === "blosc" ? { name: "blosc", configuration: {} } : { name: codec, configuration: {} };
  const make = (dtype: string, codecs: CodecMetadata[]) =>
    create_codec_pipeline({ data_type: dtype as DataType, shape: [6000], codecs });
  const i16 = cases.find((entry) => entry.name === "blosc lz4 shuffle i16")!;

  it("returns the widened chunk in the caller's buffer", async () => {
    const out = new Float32Array(new SharedArrayBuffer(6000 * 4));
    const chunk = await make("int16", [BYTES_LE, stage("blosc")]).decodeWidened(bytes(i16.encoded), out);
    expect(chunk?.data).toBe(out);
    expect(chunk?.shape).toEqual([6000]);
    const expected = new Float32Array(6000);
    expected.set(typedRaw("int16").values);
    expect(Array.from(out)).toEqual(Array.from(expected));
  });

  it("declines whatever is not one native compressor over little-endian plain bytes", async () => {
    const out = new Float32Array(6000).fill(7);
    const input = () => bytes(i16.encoded);
    // Big-endian elements, a dtype kept as it is, a transposed array, no compressor.
    expect(await make("int16", [{ name: "bytes", configuration: { endian: "big" } }, stage("blosc")]).decodeWidened(input(), out)).toBeNull();
    expect(await make("float32", [BYTES_LE, stage("blosc")]).decodeWidened(input(), out)).toBeNull();
    expect(
      await make("int16", [{ name: "transpose", configuration: { order: [0] } }, BYTES_LE, stage("blosc")]).decodeWidened(input(), out),
    ).toBeNull();
    expect(await make("int16", [BYTES_LE]).decodeWidened(input(), out)).toBeNull();
    // A chunk of another size than the shape promises.
    expect(
      await create_codec_pipeline({ data_type: "int16", shape: [5000], codecs: [BYTES_LE, stage("blosc")] }).decodeWidened(
        input(),
        new Float32Array(5000),
      ),
    ).toBeNull();
    expect(out.every((value) => value === 7)).toBe(true);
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
    const chunk = await pipeline(dtype.replace("big", ""), [BYTES, config(codec)]).decode(bytes(encoded));
    expect(Buffer.compare(valuesOf(chunk), Buffer.from(raw(dtype)))).toBe(0);
  });

  it("decodes into the caller's shared buffer on both paths", async () => {
    for (const entry of cases) {
      const size = raw(entry.dtype).byteLength;
      const out = new Uint8Array(new SharedArrayBuffer(size));
      const chunk = await pipeline(entry.dtype.replace("big", ""), [BYTES, config(entry.codec)]).decode(bytes(entry.encoded), out);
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
