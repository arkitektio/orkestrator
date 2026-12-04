/**
 * The app's own build of the zarr chunk decoders: blosc (with lz4 and zstd
 * inside), zstd and lz4 in ONE wasm module compiled with wasm SIMD
 * (`orkcodecs.wasm`, built by `scripts/build-zarr-codecs.mjs` from
 * `tools/zarr-codecs/codecs.c` and c-blosc at a pinned commit).
 *
 * Decode only, and never the last word: every entry point answers `null`
 * for input it will not handle (a blosc compressor left out of the build, a
 * zstd frame that does not state its size, a module that failed to load),
 * and the codec pipeline then decodes with numcodecs as before. Corrupt
 * input is `null` too — numcodecs is the one that reports it.
 *
 * No Emscripten JS glue: the module is `STANDALONE_WASM`, and the handful of
 * WASI imports it names (blosc reads environment variables and may print)
 * are answered here with "nothing there".
 */

export type NativeCodecName = "blosc" | "zstd" | "lz4";

export const NATIVE_CODEC_NAMES: readonly NativeCodecName[] = ["blosc", "zstd", "lz4"];

export const isNativeCodecName = (name: string): name is NativeCodecName =>
  (NATIVE_CODEC_NAMES as readonly string[]).includes(name);

export interface NativeCodecs {
  /**
   * Decode `source`. With `out`, the decoded bytes are copied from the wasm
   * heap straight into it and it is returned; a decoded size other than
   * `out.length` throws a `RangeError` (the contract of the patched
   * numcodecs codecs, see `codec-pipeline.ts`). Without `out`, a fresh array.
   * `null`: not decoded here — use the fallback.
   */
  decode(codec: NativeCodecName, source: Uint8Array, out?: Uint8Array): Uint8Array | null;
  /**
   * Decode `source`, whose bytes are little-endian elements of `dataType`,
   * and write them WIDENED to float32 into `out` (one element each): the
   * conversion runs vectorized on the wasm heap and `out` receives a plain
   * copy. The values are those of `Float32Array.set(typedArray)`. `true` when
   * `out` was filled; `false` when this build does not do it (the dtype, or
   * anything `decode` answers `null` for) — `out` is then untouched. Throws a
   * `RangeError` when the decoded size is not `out.length` elements.
   */
  decodeWidened(codec: NativeCodecName, source: Uint8Array, dataType: string, out: Float32Array): boolean;
  /** Bytes of wasm memory this instance holds (it only ever grows). */
  readonly memoryBytes: number;
}

type Exports = {
  memory: WebAssembly.Memory;
  malloc(size: number): number;
  free(pointer: number): void;
  _initialize?: () => void;
  ork_blosc_size(source: number, length: number): number;
  ork_blosc_decode(source: number, length: number, destination: number, capacity: number): number;
  ork_zstd_size(source: number, length: number): number;
  ork_zstd_decode(source: number, length: number, destination: number, capacity: number): number;
  ork_lz4_decode(source: number, length: number, destination: number, capacity: number): number;
  ork_widen_f32(kind: number, source: number, count: number, destination: number): number;
};

/** `ork_widen_f32`'s element kinds (tools/zarr-codecs/codecs.c), by zarr dtype. */
const WIDEN_KINDS: Record<string, { kind: number; bytes: number } | undefined> = {
  int8: { kind: 1, bytes: 1 },
  int16: { kind: 2, bytes: 2 },
  uint16: { kind: 3, bytes: 2 },
  int32: { kind: 4, bytes: 4 },
  uint32: { kind: 5, bytes: 4 },
  float64: { kind: 6, bytes: 8 },
};

/** Whether `decodeWidened` handles this dtype. */
export const canWidenNatively = (dataType: string): boolean => WIDEN_KINDS[dataType] !== undefined;

/** A decoded chunk larger than this is not ours to attempt (malloc is 32-bit). */
const MAX_DECODED_BYTES = 0x7fff_ffff;

/**
 * The numcodecs "lz4" codec frames a raw lz4 block with its decoded size, a
 * little-endian u32 in front.
 */
const LZ4_PREFIX_BYTES = 4;

function instantiate(module: WebAssembly.Module): NativeCodecs {
  let exports: Exports;
  const view = () => new DataView(exports.memory.buffer);

  const wasi: Record<string, (...args: number[]) => number> = {
    // No environment: blosc's BLOSC_* overrides are simply not set.
    environ_sizes_get: (countPointer, sizePointer) => {
      view().setUint32(countPointer, 0, true);
      view().setUint32(sizePointer, 0, true);
      return 0;
    },
    environ_get: () => 0,
    fd_close: () => 0,
    fd_seek: () => 70, // ESPIPE: nothing here is seekable
    // Swallow diagnostics, but report them written or libc retries.
    fd_write: (_fd, iovs, iovsLength, writtenPointer) => {
      const memory = view();
      let written = 0;
      for (let i = 0; i < iovsLength; i++) written += memory.getUint32(iovs + i * 8 + 4, true);
      memory.setUint32(writtenPointer, written, true);
      return 0;
    },
  };
  const imports: WebAssembly.Imports = {
    wasi_snapshot_preview1: wasi,
    env: { emscripten_notify_memory_growth: () => {} },
  };
  // A rebuilt module may name an import this file does not know yet: answer
  // it with "not supported" (ENOSYS) rather than fail to instantiate.
  for (const wanted of WebAssembly.Module.imports(module)) {
    if (wanted.kind !== "function") continue;
    const namespace = (imports[wanted.module] ??= {}) as Record<string, unknown>;
    namespace[wanted.name] ??= () => 52;
  }

  exports = new WebAssembly.Instance(module, imports).exports as unknown as Exports;
  exports._initialize?.();

  const heap = () => new Uint8Array(exports.memory.buffer);

  /**
   * Decode `source` on the wasm heap and hand the result to `use` while it is
   * still there (pointer + byte size); both buffers are freed afterwards.
   * `expectedBytes` is the size the caller's buffer promises: a decoded size
   * that differs throws a `RangeError`. `null`: not decoded here.
   */
  const withDecoded = <T>(
    codec: NativeCodecName,
    source: Uint8Array,
    expectedBytes: number | undefined,
    use: (pointer: number, size: number) => T | null,
  ): T | null => {
    let payload = source;
    let size: number;
    if (codec === "lz4") {
      if (source.byteLength < LZ4_PREFIX_BYTES) return null;
      size = new DataView(source.buffer, source.byteOffset, LZ4_PREFIX_BYTES).getUint32(0, true);
      payload = source.subarray(LZ4_PREFIX_BYTES);
    } else {
      size = -1;
    }
    if (payload.byteLength === 0 || payload.byteLength > MAX_DECODED_BYTES) return null;

    const sourcePointer = exports.malloc(payload.byteLength);
    if (sourcePointer === 0) return null;
    let destinationPointer = 0;
    try {
      heap().set(payload, sourcePointer);
      if (codec === "blosc") size = exports.ork_blosc_size(sourcePointer, payload.byteLength);
      else if (codec === "zstd") {
        size = exports.ork_zstd_size(sourcePointer, payload.byteLength);
        // A streamed frame does not say how large it is. The caller's buffer
        // is the size the chunk shape promises: decode against that.
        if (size === -1 && expectedBytes !== undefined) size = expectedBytes;
      }
      if (!(size >= 0) || size > MAX_DECODED_BYTES) return null;
      if (expectedBytes !== undefined && size !== expectedBytes) {
        throw new RangeError(`decoded ${size} bytes into a buffer of ${expectedBytes}`);
      }

      // malloc(0) may answer 0; an empty chunk needs no destination at all.
      destinationPointer = size > 0 ? exports.malloc(size) : 0;
      if (size > 0 && destinationPointer === 0) return null;
      const written =
        size === 0
          ? 0
          : codec === "blosc"
            ? exports.ork_blosc_decode(sourcePointer, payload.byteLength, destinationPointer, size)
            : codec === "zstd"
              ? exports.ork_zstd_decode(sourcePointer, payload.byteLength, destinationPointer, size)
              : exports.ork_lz4_decode(sourcePointer, payload.byteLength, destinationPointer, size);
      if (written !== size) return null;
      return use(destinationPointer, size);
    } finally {
      if (destinationPointer !== 0) exports.free(destinationPointer);
      exports.free(sourcePointer);
    }
  };

  const decode = (codec: NativeCodecName, source: Uint8Array, out?: Uint8Array): Uint8Array | null =>
    withDecoded(codec, source, out?.byteLength, (pointer, size) => {
      // The one copy: wasm heap → where the chunk lives. (`heap()` afresh:
      // the mallocs may have grown, and so replaced, the buffer.)
      const decoded = heap().subarray(pointer, pointer + size);
      if (out) {
        out.set(decoded);
        return out;
      }
      return decoded.slice();
    });

  const decodeWidened = (
    codec: NativeCodecName,
    source: Uint8Array,
    dataType: string,
    out: Float32Array,
  ): boolean => {
    const widen = WIDEN_KINDS[dataType];
    if (!widen || out.length === 0) return false;
    const done = withDecoded(codec, source, out.length * widen.bytes, (pointer, size) => {
      const floatBytes = out.length * Float32Array.BYTES_PER_ELEMENT;
      const floatPointer = exports.malloc(floatBytes);
      if (floatPointer === 0) return null;
      try {
        if (exports.ork_widen_f32(widen.kind, pointer, size / widen.bytes, floatPointer) !== 0) return null;
        // malloc aligns to 8, so the view is a legal Float32Array; a
        // same-type `set` is a plain copy, into a shared buffer too.
        out.set(new Float32Array(exports.memory.buffer, floatPointer, out.length));
        return true;
      } finally {
        exports.free(floatPointer);
      }
    });
    return done === true;
  };

  return {
    decode,
    decodeWidened,
    get memoryBytes() {
      return exports.memory.buffer.byteLength;
    },
  };
}

const moduleUrl = new URL("./orkcodecs.wasm", import.meta.url);

async function compileModule(): Promise<WebAssembly.Module> {
  if (moduleUrl.protocol === "file:") {
    // Tests (node): there is no fetch for a file. Kept out of the bundler's
    // sight — the renderer never takes this branch.
    const fsModule = "node:fs/promises";
    const { readFile } = (await import(/* @vite-ignore */ fsModule)) as typeof import("node:fs/promises");
    return WebAssembly.compile(await readFile(moduleUrl));
  }
  const response = await fetch(moduleUrl);
  if (!response.ok) throw new Error(`orkcodecs.wasm: ${response.status}`);
  try {
    // Streaming compilation is what the browser can cache compiled code for.
    return await WebAssembly.compileStreaming(response.clone());
  } catch {
    // A server that does not say `application/wasm`.
    return WebAssembly.compile(await response.arrayBuffer());
  }
}

/**
 * A wasm memory never shrinks: one 300 MB chunk would leave every codec
 * worker holding 300 MB (plus its compressed size) for good. Past this, the
 * instance is dropped after the decode and the next one starts from a fresh
 * 2 MB memory — instantiating the compiled module again is cheap.
 */
export const NATIVE_CODEC_RECYCLE_BYTES = 192 * 1024 * 1024;

let compiled: Promise<WebAssembly.Module | null> | undefined;
let instance: NativeCodecs | null = null;
let warned = false;

/**
 * This thread's decoders, or `null` when the module cannot be loaded here
 * (the pipeline then runs on numcodecs alone). Compiles once per thread.
 */
export async function nativeCodecs(): Promise<NativeCodecs | null> {
  if (instance) return instance;
  const module = await nativeCodecModule();
  if (!module) return null;
  // Two awaiting decodes may both get here; the second reuses the first's.
  instance ??= instantiate(module);
  return instance;
}

/**
 * The compiled module, for handing to other threads (`adoptNativeCodecModule`):
 * a `WebAssembly.Module` crosses `postMessage` without being compiled again.
 * `null` when it cannot be loaded here.
 */
export function nativeCodecModule(): Promise<WebAssembly.Module | null> {
  compiled ??= compileModule().catch((error) => {
    if (!warned) {
      warned = true;
      console.warn("[zarr] native codecs unavailable; decoding with numcodecs", error);
    }
    return null;
  });
  return compiled;
}

/**
 * Use a module another thread compiled. Each codec worker used to fetch and
 * compile the same few hundred kilobytes itself, up to twelve times over on a
 * cold open; the window compiles once and posts it. Ignored when this thread
 * already has one, or has started on its own (a chunk arrived first).
 */
export function adoptNativeCodecModule(module: WebAssembly.Module): void {
  compiled ??= Promise.resolve(module);
}

/** This thread's decoders if they are loaded already — for synchronous callers. */
export function nativeCodecsIfLoaded(): NativeCodecs | null {
  return instance;
}

/** Start loading the module without waiting for a chunk to ask. */
export function warmNativeCodecs(): Promise<void> {
  return nativeCodecs().then(() => undefined);
}

/** Call after a decode: lets go of an instance whose memory grew past the cap. */
export function recycleNativeCodecsIfLarge(limitBytes = NATIVE_CODEC_RECYCLE_BYTES): boolean {
  if (!instance || instance.memoryBytes <= limitBytes) return false;
  instance = null;
  return true;
}

/** Test seam: forget the compiled module and the instance. */
export function resetNativeCodecsForTests(): void {
  compiled = undefined;
  instance = null;
  warned = false;
}
