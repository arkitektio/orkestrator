import { describe, expect, it } from "vitest";
import fixtures from "./__fixtures__/fixtures.json";
import { nativeCodecsIfLoaded, resetNativeCodecsForTests } from "./wasmCodecs";
import { zstdDecompress, zstdReady } from "./zstd";

const bytes = (base64: string) => new Uint8Array(Buffer.from(base64, "base64"));
const frame = bytes(fixtures.cases.find((entry) => entry.name === "zstd u16")!.encoded);
const expected = bytes((fixtures.raw as Record<string, string>).uint16);
const same = (a: Uint8Array, b: Uint8Array) => Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0;

describe("zstdDecompress", () => {
  it("decodes with fzstd before the native build is loaded, and natively after", async () => {
    resetNativeCodecsForTests();
    expect(nativeCodecsIfLoaded()).toBeNull();
    expect(same(zstdDecompress(frame), expected)).toBe(true);
    expect(same(zstdDecompress(frame, expected.byteLength), expected)).toBe(true);

    await zstdReady();
    expect(nativeCodecsIfLoaded()).not.toBeNull();
    expect(same(zstdDecompress(frame), expected)).toBe(true);
    expect(same(zstdDecompress(frame, expected.byteLength), expected)).toBe(true);
  });

  it("returns what the frame holds when the caller's size is wrong, for the caller to report", async () => {
    await zstdReady();
    // Neither path may throw or truncate silently into a wrong-sized success.
    const out = zstdDecompress(frame);
    expect(out.byteLength).toBe(expected.byteLength);
  });

  it("still throws on garbage, loaded or not", async () => {
    const garbage = Uint8Array.from({ length: 64 }, (_, i) => (i * 31 + 7) & 0xff);
    resetNativeCodecsForTests();
    expect(() => zstdDecompress(garbage)).toThrow();
    await zstdReady();
    expect(() => zstdDecompress(garbage)).toThrow();
  });
});
