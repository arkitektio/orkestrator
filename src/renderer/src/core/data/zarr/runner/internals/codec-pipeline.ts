/**
 * Codec pipeline builder — adapted from zarrita.js/src/codecs.ts
 *
 * Uses zarrita's publicly exported `registry` to load codecs and
 * builds encode/decode pipelines from codec metadata.
 *
 * Self-contained — only imports `registry` from zarrita's public API.
 */

import { registry } from 'zarrita'
import type { Chunk, CodecMetadata, DataType } from 'zarrita'
import {
  canWidenNatively,
  isNativeCodecName,
  nativeCodecs,
  recycleNativeCodecsIfLarge,
  warmNativeCodecs,
  type NativeCodecName,
} from '../../codecs/wasmCodecs.js'
import { get_ctr, get_strides } from './util.js'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface ChunkMetadata<D extends DataType> {
  data_type: D
  shape: number[]
  codecs: CodecMetadata[]
}

// Codec interfaces — matching zarrita's internal shape
interface CodecEntry {
  fromConfig: (config: unknown, meta: ChunkMetadata<DataType>) => Codec
  kind?: 'array_to_array' | 'array_to_bytes' | 'bytes_to_bytes'
}

interface Codec {
  kind?: string
  encode: (data: unknown) => Promise<unknown> | unknown
  decode: (data: unknown) => Promise<unknown> | unknown
}

interface ArrayToArrayCodec<D extends DataType> {
  encode: (data: Chunk<D>) => Promise<Chunk<D>> | Chunk<D>
  decode: (data: Chunk<D>) => Promise<Chunk<D>> | Chunk<D>
}

interface ArrayToBytesCodec<D extends DataType> {
  encode: (data: Chunk<D>) => Promise<Uint8Array> | Uint8Array
  decode: (data: Uint8Array) => Promise<Chunk<D>> | Chunk<D>
}

interface BytesToBytesCodec {
  encode: (data: Uint8Array) => Promise<Uint8Array>
  /**
   * `out`, when given, is where the decoded bytes should land. The numcodecs
   * wasm codecs (blosc, zstd, lz4 — see `patches/numcodecs@0.3.2.patch`) copy
   * straight from their heap into it and return it; they throw a `RangeError`
   * when the decoded size is not exactly `out.length`. Codecs that know
   * nothing of `out` ignore it and return an array of their own.
   */
  decode: (data: Uint8Array, out?: Uint8Array) => Promise<Uint8Array>
  /**
   * Decode and widen to float32 in one go (`NativeCodecs.decodeWidened`):
   * `true` when `out` holds the chunk. Only the native-first codecs have it.
   */
  decodeWidened?: (data: Uint8Array, dataType: string, out: Float32Array) => Promise<boolean>
}

// ---------------------------------------------------------------------------
// Fallback BytesCodec
// ---------------------------------------------------------------------------

const LITTLE_ENDIAN_OS = (() => {
  const a = new Uint32Array([0x12345678])
  const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength)
  return !(b[0] === 0x12)
})()

function byteswap_inplace(view: Uint8Array, bytes_per_element: number) {
  const numFlips = bytes_per_element / 2
  const endByteIndex = bytes_per_element - 1
  let t = 0
  for (let i = 0; i < view.length; i += bytes_per_element) {
    for (let j = 0; j < numFlips; j += 1) {
      t = view[i + j]
      view[i + j] = view[i + endByteIndex - j]
      view[i + endByteIndex - j] = t
    }
  }
}

/**
 * Fallback BytesCodec for when no explicit array_to_bytes codec is specified.
 * Handles TypedArray <-> Uint8Array conversion with optional endian swap.
 */
function createBytesCodec<D extends DataType>(
  endian: 'little' | 'big' | undefined,
  meta: ChunkMetadata<D>,
): ArrayToBytesCodec<D> {
  const Ctr = get_ctr(meta.data_type)
  const shape = meta.shape
  const stride = get_strides(shape, 'C')
  const sample = new (Ctr as unknown as { new (n: number): { BYTES_PER_ELEMENT: number } })(0)
  const BYTES_PER_ELEMENT = sample.BYTES_PER_ELEMENT

  return {
    encode(chunk: Chunk<D>): Uint8Array {
      const bytes = new Uint8Array(
        (chunk.data as unknown as { buffer: ArrayBuffer }).buffer,
        (chunk.data as unknown as { byteOffset: number }).byteOffset,
        (chunk.data as unknown as { byteLength: number }).byteLength,
      )
      if (LITTLE_ENDIAN_OS && endian === 'big') {
        byteswap_inplace(bytes, BYTES_PER_ELEMENT)
      }
      return bytes
    },
    decode(bytes: Uint8Array): Chunk<D> {
      if (LITTLE_ENDIAN_OS && endian === 'big') {
        byteswap_inplace(bytes, BYTES_PER_ELEMENT)
      }
      return {
        data: new (Ctr as unknown as { new (buf: ArrayBuffer, off: number, len: number): unknown })(
          bytes.buffer as ArrayBuffer,
          bytes.byteOffset,
          bytes.byteLength / BYTES_PER_ELEMENT,
        ) as Chunk<D>['data'],
        shape,
        stride,
      }
    },
  }
}

// ---------------------------------------------------------------------------
// Load codecs from registry
// ---------------------------------------------------------------------------

/**
 * Start loading the decompressors nearly every pyramid uses, without waiting
 * for a decode to ask: the app's own wasm build of blosc / zstd / lz4
 * (`codecs/wasmCodecs.ts`), one module of a few hundred kilobytes, compiled
 * PER WORKER. The pool hands the first tasks to the least-loaded workers,
 * i.e. to every cold one in turn, so on a cold open each of the first bricks
 * would otherwise pay that compile on the first-pixel path. A worker is
 * spawned (prewarmed) well before its first task; this spends that idle time.
 *
 * numcodecs is NOT warmed any more: it is the fallback, loaded only by a
 * chunk the native build hands back.
 */
export function warmCommonCodecs(): void {
  warmNativeCodecs()
}

/**
 * blosc / zstd / lz4 as the pipeline uses them: the native build first, the
 * registry's codec (numcodecs) for whatever it hands back and for encoding.
 * The numcodecs module — several hundred kilobytes with its wasm inlined — is
 * imported only when that first happens.
 */
function nativeFirstCodec<D extends DataType>(
  name: NativeCodecName,
  meta: CodecMetadata,
  chunk_meta: ChunkMetadata<D>,
): BytesToBytesCodec {
  let stock: Promise<BytesToBytesCodec> | undefined
  const fallback = (): Promise<BytesToBytesCodec> =>
    (stock ??= (async () => {
      const factory = registry.get(name)
      if (!factory) throw new Error(`Unknown codec: ${name}`)
      const CodecClass = (await factory()) as unknown as CodecEntry
      return CodecClass.fromConfig(meta.configuration, chunk_meta) as unknown as BytesToBytesCodec
    })())
  return {
    async encode(data) {
      return (await fallback()).encode(data)
    },
    async decode(data, out) {
      const native = await nativeCodecs()
      if (native) {
        // Throws a RangeError for an `out` of the wrong size, like the
        // patched numcodecs codecs do: the pipeline handles that one.
        const decoded = native.decode(name, data, out)
        recycleNativeCodecsIfLarge()
        if (decoded) return decoded
      }
      return (await fallback()).decode(data, out)
    },
    async decodeWidened(data, dataType, out) {
      const native = await nativeCodecs()
      if (!native) return false
      const done = native.decodeWidened(name, data, dataType, out)
      recycleNativeCodecsIfLarge()
      return done
    },
  }
}

async function load_codecs<D extends DataType>(chunk_meta: ChunkMetadata<D>) {
  const promises = chunk_meta.codecs.map(async (meta) => {
    if (isNativeCodecName(meta.name)) {
      const codec = nativeFirstCodec(meta.name, meta, chunk_meta)
      return { CodecClass: { fromConfig: () => codec } as unknown as CodecEntry, meta }
    }
    const factory = registry.get(meta.name)
    if (!factory) throw new Error(`Unknown codec: ${meta.name}`)
    const CodecClass = await factory()
    return { CodecClass: CodecClass as unknown as CodecEntry, meta }
  })

  const array_to_array: ArrayToArrayCodec<D>[] = []
  let array_to_bytes: ArrayToBytesCodec<D> | undefined
  const bytes_to_bytes: BytesToBytesCodec[] = []
  // The bytes that come out of the LAST decoded bytes→bytes stage are the
  // array's own bytes — one fixed-size element after another — exactly when
  // the array→bytes codec is the plain `bytes` codec (or its default).
  // Sharding, vlen-utf8 and the like give those bytes a structure of their
  // own, and their size cannot be told from the chunk shape.
  let plainBytes = true
  // Whether those bytes are little-endian elements (what `decodeWidened` reads).
  let littleEndian = true

  for await (const { CodecClass, meta } of promises) {
    const codec = CodecClass.fromConfig(meta.configuration, chunk_meta)
    switch (codec.kind) {
      case 'array_to_array':
        array_to_array.push(codec as unknown as ArrayToArrayCodec<D>)
        break
      case 'array_to_bytes':
        array_to_bytes = codec as unknown as ArrayToBytesCodec<D>
        if (meta.name !== 'bytes') plainBytes = false
        else if ((meta.configuration as { endian?: string } | undefined)?.endian === 'big') littleEndian = false
        break
      default:
        bytes_to_bytes.push(codec as unknown as BytesToBytesCodec)
    }
  }

  if (!array_to_bytes) {
    // Default BytesCodec for numeric types
    array_to_bytes = createBytesCodec('little', chunk_meta)
  }

  return { array_to_array, array_to_bytes, bytes_to_bytes, plainBytes, littleEndian }
}

/**
 * Bytes one decoded chunk of this shape and dtype holds, or `null` for a
 * dtype without a fixed-size typed array (strings, objects).
 */
export function decodedChunkByteLength(data_type: DataType, shape: readonly number[]): number | null {
  try {
    const Ctr = get_ctr(data_type) as unknown as { BYTES_PER_ELEMENT: number }
    return shape.reduce((count, extent) => count * extent, 1) * Ctr.BYTES_PER_ELEMENT
  } catch {
    return null
  }
}

// ---------------------------------------------------------------------------
// create_codec_pipeline
// ---------------------------------------------------------------------------

/**
 * Create a codec pipeline from chunk metadata.
 *
 * Uses zarrita's publicly exported `registry` to resolve codec implementations.
 * Lazily loads codecs on first encode/decode call, then caches them.
 *
 * @param chunk_metadata - The data_type, chunk_shape, and codecs array
 * @returns An object with encode and decode methods
 */
export function create_codec_pipeline<D extends DataType>(
  chunk_metadata: ChunkMetadata<D>,
): {
  encode(chunk: Chunk<D>): Promise<Uint8Array>
  /**
   * `out` — a buffer of exactly the chunk's decoded byte length
   * (`decodedChunkByteLength`) for the decompressed bytes to land in, so the
   * chunk's typed array is a view of it. The caller passes a
   * SharedArrayBuffer-backed one and saves the copy that used to move the
   * result there afterwards. Used only where it is safe (a compressor as the
   * last stage in front of the plain `bytes` codec); the returned chunk says
   * whether it was: compare `chunk.data.buffer` with `out.buffer`.
   */
  decode(bytes: Uint8Array, out?: Uint8Array): Promise<Chunk<D>>
  /**
   * Decode straight to float32: the chunk's values widened as
   * `Float32Array.set` would, written into `out` (one element per voxel of
   * the chunk shape). `null` when this pipeline cannot — anything but one of
   * the native compressors in front of little-endian plain bytes, a dtype the
   * build does not widen, a chunk of another size — and the caller decodes
   * and widens the ordinary way; `out` is untouched then.
   */
  decodeWidened(bytes: Uint8Array, out: Float32Array): Promise<Chunk<'float32'> | null>
} {
  let codecs: Awaited<ReturnType<typeof load_codecs<D>>>

  return {
    async encode(chunk: Chunk<D>): Promise<Uint8Array> {
      if (!codecs) codecs = await load_codecs(chunk_metadata)
      for (const codec of codecs.array_to_array) {
        chunk = await codec.encode(chunk)
      }
      let bytes = await codecs.array_to_bytes.encode(chunk)
      for (const codec of codecs.bytes_to_bytes) {
        bytes = await codec.encode(bytes)
      }
      return bytes
    },
    async decode(bytes: Uint8Array, out?: Uint8Array): Promise<Chunk<D>> {
      if (!codecs) codecs = await load_codecs(chunk_metadata)
      for (let i = codecs.bytes_to_bytes.length - 1; i >= 0; i--) {
        if (i === 0 && out && codecs.plainBytes) {
          try {
            bytes = await codecs.bytes_to_bytes[0].decode(bytes, out)
            continue
          } catch (error) {
            // Not the size the shape promised (a writer that stores short
            // chunks): decode it the ordinary way and let the caller's shape
            // handling deal with what comes out. Any other failure is real.
            if (!(error instanceof RangeError)) throw error
          }
        }
        bytes = await codecs.bytes_to_bytes[i].decode(bytes)
      }
      let chunk = await codecs.array_to_bytes.decode(bytes)
      for (let i = codecs.array_to_array.length - 1; i >= 0; i--) {
        chunk = await codecs.array_to_array[i].decode(chunk)
      }
      return chunk
    },
    async decodeWidened(bytes: Uint8Array, out: Float32Array): Promise<Chunk<'float32'> | null> {
      if (!codecs) codecs = await load_codecs(chunk_metadata)
      const stage = codecs.bytes_to_bytes.length === 1 ? codecs.bytes_to_bytes[0] : undefined
      if (
        !stage?.decodeWidened ||
        !codecs.plainBytes ||
        !codecs.littleEndian ||
        codecs.array_to_array.length > 0 ||
        !canWidenNatively(chunk_metadata.data_type)
      ) {
        return null
      }
      try {
        if (!(await stage.decodeWidened(bytes, chunk_metadata.data_type, out))) return null
      } catch (error) {
        // A chunk stored short: the ordinary path knows what to do with it.
        if (error instanceof RangeError) return null
        throw error
      }
      const shape = chunk_metadata.shape
      return { data: out, shape, stride: get_strides(shape, 'C') } as Chunk<'float32'>
    },
  }
}
