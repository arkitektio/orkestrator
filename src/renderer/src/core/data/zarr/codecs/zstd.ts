import { decompress as fzstdDecompress } from "fzstd";
import { nativeCodecsIfLoaded, recycleNativeCodecsIfLarge, warmNativeCodecs } from "./wasmCodecs";

/**
 * Synchronous zstd for everything that is not a zarr chunk: fabriks mesh
 * blobs, konnektion rows, Parquet pages.
 *
 * Those decoded with `fzstd`, a pure-JS decoder; the app's wasm build
 * (`wasmCodecs.ts`) is the same libzstd the chunk workers use and measured
 * 5.8x faster on a 16 MB frame (34 ms against 198 ms, node, Apple Silicon).
 * The callers are synchronous and a wasm module loads asynchronously, so this
 * uses the native decoder WHEN IT IS LOADED on this thread and `fzstd` until
 * then, and for anything the native build hands back (a frame that does not
 * state its size and no `expectedBytes`, several frames in one buffer,
 * corrupt input — `fzstd` is the one that reports it). Importing this file
 * starts the load.
 *
 * `expectedBytes`: the decoded size, where the caller knows it. Needed for
 * frames written without a content size; the result's length is NOT checked
 * against it here — the callers each have their own words for a mismatch.
 */
export function zstdDecompress(input: Uint8Array, expectedBytes?: number): Uint8Array {
  const native = nativeCodecsIfLoaded();
  if (native) {
    try {
      const decoded =
        native.decode("zstd", input) ??
        (expectedBytes !== undefined && expectedBytes > 0
          ? native.decode("zstd", input, new Uint8Array(expectedBytes))
          : null);
      recycleNativeCodecsIfLarge();
      if (decoded) return decoded;
    } catch (error) {
      // A size other than `expectedBytes`: fzstd decodes it and the caller says so.
      if (!(error instanceof RangeError)) throw error;
    }
  }
  return expectedBytes !== undefined
    ? fzstdDecompress(input, new Uint8Array(expectedBytes))
    : fzstdDecompress(input);
}

/** Resolves once the native decoder is usable on this thread (or cannot be). */
export const zstdReady = (): Promise<void> => warmNativeCodecs();

void zstdReady();
