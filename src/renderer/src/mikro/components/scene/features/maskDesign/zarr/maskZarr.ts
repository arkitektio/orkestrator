/**
 * The zarr v3 a committed mask is written as: one array per pyramid level,
 * each its own datalayer store (`createArrayDataset` takes level 0 as `data`
 * and the others as `scales[].array`).
 *
 * - `fill_value: 0` and **sparse**: a chunk that is all background is never
 *   uploaded. A missing chunk object reads as fill — zarr's own rule, which our
 *   reader follows (a 404 becomes a fill chunk, `runner/codec-worker.ts`) and
 *   which the datalayer never checks (`finishZarrUpload` reads `zarr.json`
 *   only).
 * - `dimension_names` = the declared axis names: mikro compares them with the
 *   `axes` it is given and refuses a mismatch (`assert_axes_describe_the_store`).
 * - Codecs `bytes` (little endian) + `gzip`. gzip because the browser encodes
 *   it natively (`CompressionStream`) and zarrita decodes it natively; zarrita
 *   does not encode gzip itself, and zstd would mean shipping a wasm encoder.
 *   Masks are long runs of one id, which gzip handles well.
 *
 * `zarr.json` is uploaded LAST, like fabriks' manifest: a store without it is
 * an unfinished upload nothing will register.
 */

export const ZARR_JSON = "zarr.json";

export const MASK_GZIP_LEVEL = 5;

export type ZarrCodecMetadata = { name: string; configuration: Record<string, unknown> };

export const MASK_CODECS: ZarrCodecMetadata[] = [
  { name: "bytes", configuration: { endian: "little" } },
  { name: "gzip", configuration: { level: MASK_GZIP_LEVEL } },
];

export type MaskArrayMetadata = {
  zarr_format: 3;
  node_type: "array";
  shape: number[];
  data_type: "uint32";
  chunk_grid: { name: "regular"; configuration: { chunk_shape: number[] } };
  chunk_key_encoding: { name: "default"; configuration: { separator: "/" } };
  fill_value: 0;
  codecs: ZarrCodecMetadata[];
  dimension_names: string[];
  attributes: Record<string, unknown>;
};

export const maskArrayMetadata = (opts: {
  shape: readonly number[];
  chunks: readonly number[];
  dimensionNames: readonly string[];
  attributes?: Record<string, unknown>;
}): MaskArrayMetadata => {
  if (opts.shape.length !== opts.chunks.length || opts.shape.length !== opts.dimensionNames.length) {
    throw new Error("Shape, chunks and dimension names must have the same rank.");
  }
  return {
    zarr_format: 3,
    node_type: "array",
    shape: [...opts.shape],
    data_type: "uint32",
    chunk_grid: { name: "regular", configuration: { chunk_shape: [...opts.chunks] } },
    chunk_key_encoding: { name: "default", configuration: { separator: "/" } },
    fill_value: 0,
    codecs: MASK_CODECS,
    dimension_names: [...opts.dimensionNames],
    attributes: opts.attributes ?? {},
  };
};

export const encodeZarrJson = (metadata: MaskArrayMetadata): Uint8Array =>
  new TextEncoder().encode(JSON.stringify(metadata, null, 2));

const LITTLE_ENDIAN_HOST = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;

const gzip = async (bytes: Uint8Array): Promise<Uint8Array> => {
  const stream = new Blob([bytes as unknown as BlobPart]).stream().pipeThrough(new CompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
};

/** Encode one full chunk buffer through `MASK_CODECS`. */
export const encodeMaskChunk = async (buffer: Uint32Array): Promise<Uint8Array> => {
  let bytes = new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  if (!LITTLE_ENDIAN_HOST) {
    const swapped = new Uint8Array(bytes);
    for (let index = 0; index < swapped.length; index += 4) {
      swapped.set([bytes[index + 3], bytes[index + 2], bytes[index + 1], bytes[index]], index);
    }
    bytes = swapped;
  }
  return gzip(bytes);
};
