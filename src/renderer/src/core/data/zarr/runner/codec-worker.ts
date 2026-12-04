/**
 * Read-only codec worker for zarr chunk fetching and decoding.
 */

import type { Chunk, DataType } from 'zarrita'

import { adoptNativeCodecModule } from '../codecs/wasmCodecs.js'
import { create_codec_pipeline, warmCommonCodecs } from './internals/codec-pipeline.js'
import { decodeTargetFor, edgeChunkOf, keepsOwnDtype, widenTargetFor } from './internals/decodeTarget.js'
import { createBuffer, get_ctr } from './internals/util.js'
import {
  deserializeRequestInit,
  fetchS3Path,
  type S3FetchConfig,
  type SerializedRequestInit,
} from './s3-request.js'
import type { CodecChunkMeta, TextureChunkBounds } from './types.js'

const ctx = self as unknown as DedicatedWorkerGlobalScope & {
  onmessage: ((event: MessageEvent<WorkerMessage>) => void | Promise<void>) | null
}

type TextureCompatibleDataType = 'uint8' | 'uint16' | 'float32'
type TextureFidelity = 'default' | 'low' | 'high' | 'raw16' | 'exact'

type TextureCompatibleChunk = Chunk<'uint8'> | Chunk<'uint16'> | Chunk<'float32'>

function now(): number {
  return performance.now()
}

// Resource Timing entries are only consulted for the opt-in per-chunk timing
// log (requests carrying `timing: true`). Bound the buffer ONCE here instead
// of scanning `getEntriesByType('resource').length` on every chunk fetch:
// when the buffer fills, the browser fires this event and we drop the
// entries wholesale. A clear can race a concurrent fetch out of its entry,
// which only costs a `null` transport reading in the (opt-in) log.
try {
  performance.setResourceTimingBufferSize(200)
  performance.addEventListener('resourcetimingbufferfull', () => performance.clearResourceTimings())
} catch {
  // Not every worker runtime exposes the Resource Timing buffer API.
}

function convertChunkToTexturePrecision(
  chunk: Chunk<DataType>,
  targetType: 'uint8' | 'uint16',
  useSharedArrayBuffer: boolean,
): {
  chunk: Chunk<'uint8'> | Chunk<'uint16'>
  promotedType: TextureCompatibleDataType
  textureBounds: TextureChunkBounds
} {
  const source = chunk.data as ArrayLike<number | bigint>
  const outputMax = targetType === 'uint8' ? 255 : 65535
  const outputBuffer = createBuffer(
    source.length * (targetType === 'uint8' ? Uint8Array.BYTES_PER_ELEMENT : Uint16Array.BYTES_PER_ELEMENT),
    useSharedArrayBuffer,
  )
  const output = targetType === 'uint8'
    ? new Uint8Array(outputBuffer)
    : new Uint16Array(outputBuffer)
  let localMin = Number.POSITIVE_INFINITY
  let localMax = Number.NEGATIVE_INFINITY

  for (let i = 0; i < source.length; i++) {
    const numericValue = Number(source[i])
    if (!Number.isFinite(numericValue)) {
      continue
    }

    localMin = Math.min(localMin, numericValue)
    localMax = Math.max(localMax, numericValue)
  }

  if (!Number.isFinite(localMin) || !Number.isFinite(localMax)) {
    localMin = 0
    localMax = 0
  }

  const sourceRange = localMax - localMin

  for (let i = 0; i < source.length; i++) {
    const numericValue = Number(source[i])
    if (!Number.isFinite(numericValue)) {
      output[i] = 0
      continue
    }

    const normalized = sourceRange <= 0
      ? 0
      : Math.min(1, Math.max(0, (numericValue - localMin) / sourceRange))
    output[i] = Math.round(normalized * outputMax)
  }

  return {
    chunk: {
      data: output,
      shape: chunk.shape,
      stride: chunk.stride,
    } as Chunk<'uint8'> | Chunk<'uint16'>,
    promotedType: targetType,
    textureBounds: {
      localMin,
      localMax,
    },
  }
}

function promoteChunkForTexture(
  chunk: Chunk<DataType>,
  _sourceDataType: DataType,
  textureFidelity: TextureFidelity,
  useSharedArrayBuffer: boolean,
): {
  chunk: TextureCompatibleChunk
  /** Undefined = the array's own dtype ('exact'); the main thread rebuilds it
   * from the codec meta (`createPromotedArray`). */
  promotedType: TextureCompatibleDataType | undefined
  textureBounds?: TextureChunkBounds
} {
  if (textureFidelity === 'exact') {
    return {
      chunk: ensureSharedNativeIfNeeded(chunk, useSharedArrayBuffer) as unknown as TextureCompatibleChunk,
      promotedType: undefined,
    }
  }

  if (textureFidelity === 'low') {
    return convertChunkToTexturePrecision(chunk, 'uint8', useSharedArrayBuffer)
  }

  if (textureFidelity === 'high') {
    return convertChunkToTexturePrecision(chunk, 'uint16', useSharedArrayBuffer)
  }

  if (chunk.data instanceof Uint8Array || chunk.data instanceof Uint8ClampedArray) {
    const uint8Data =
      chunk.data instanceof Uint8Array
        ? chunk.data
        : new Uint8Array(chunk.data.buffer, chunk.data.byteOffset, chunk.data.byteLength)
    return {
      chunk: ensureSharedChunkIfNeeded(
        {
          data: uint8Data,
          shape: chunk.shape,
          stride: chunk.stride,
        } as Chunk<'uint8'>,
        useSharedArrayBuffer,
      ),
      promotedType: 'uint8',
    }
  }

  if (chunk.data instanceof Float32Array) {
    return {
      chunk: ensureSharedChunkIfNeeded(chunk as Chunk<'float32'>, useSharedArrayBuffer),
      promotedType: 'float32',
    }
  }

  // 'raw16': uint16 passes through unwidened (RAW values — no rescale), so a
  // 16-bit chunk costs 2 B/voxel in caches and transfers instead of the
  // promoted float32's 4. Every other dtype falls through to the default
  // widening below. Consumers opting in MUST read Uint16Array chunk data.
  if (textureFidelity === 'raw16' && chunk.data instanceof Uint16Array) {
    return {
      chunk: ensureSharedChunkIfNeeded(chunk as Chunk<'uint16'>, useSharedArrayBuffer),
      promotedType: 'uint16',
    }
  }

  const source = chunk.data as ArrayLike<number | bigint>
  const promoted = new Float32Array(
    createBuffer(source.length * Float32Array.BYTES_PER_ELEMENT, useSharedArrayBuffer),
  )
  if (
    typeof BigInt64Array !== 'undefined' &&
    (source instanceof BigInt64Array || source instanceof BigUint64Array)
  ) {
    // BigInt sources need the explicit Number() per element.
    for (let i = 0; i < source.length; i++) {
      promoted[i] = Number(source[i])
    }
  } else {
    // Native typed-array widening (uint16/int16/uint32/int32/float64 → f32):
    // dramatically faster than the scalar loop for large microscopy chunks.
    promoted.set(source as ArrayLike<number>)
  }

  return {
    chunk: {
      data: promoted,
      shape: chunk.shape,
      stride: chunk.stride,
    } as Chunk<'float32'>,
    promotedType: 'float32',
  }
}

function ensureSharedChunkIfNeeded<D extends 'uint8' | 'uint16' | 'float32'>(
  chunk: Chunk<D>,
  useSharedArrayBuffer: boolean,
): Chunk<D> {
  if (!useSharedArrayBuffer) {
    return chunk
  }

  const dataView = chunk.data as unknown as {
    buffer: ArrayBufferLike
    byteOffset: number
    byteLength: number
  }

  if (typeof SharedArrayBuffer !== 'undefined' && dataView.buffer instanceof SharedArrayBuffer) {
    return chunk
  }

  const Ctr = get_ctr(DTYPE_BY_PROMOTED_ARRAY.get((chunk.data as unknown as { constructor: Function }).constructor) ?? 'float32') as unknown as {
    new (buffer: ArrayBufferLike, byteOffset?: number, length?: number): Chunk<D>['data']
    BYTES_PER_ELEMENT: number
  }
  const sharedBuffer = createBuffer(dataView.byteLength, true)
  const sharedData = new Ctr(sharedBuffer, 0, dataView.byteLength / Ctr.BYTES_PER_ELEMENT)
  sharedData.set(chunk.data as unknown as ArrayLike<number>)

  return {
    data: sharedData,
    shape: chunk.shape,
    stride: chunk.stride,
  }
}

/** `ensureSharedChunkIfNeeded` for a chunk in its OWN dtype: the copy keeps the
 * source constructor (BigInt64Array stays BigInt64Array), so nothing widens. */
function ensureSharedNativeIfNeeded(chunk: Chunk<DataType>, useSharedArrayBuffer: boolean): Chunk<DataType> {
  const source = chunk.data as unknown as {
    buffer: ArrayBufferLike
    byteLength: number
    length: number
    constructor: new (buffer: ArrayBufferLike, byteOffset: number, length: number) => { set(src: unknown): void }
  }
  if (!useSharedArrayBuffer) return chunk
  if (typeof SharedArrayBuffer !== 'undefined' && source.buffer instanceof SharedArrayBuffer) return chunk
  const Ctr = source.constructor
  const shared = new Ctr(createBuffer(source.byteLength, true), 0, source.length)
  shared.set(source)
  return { data: shared as unknown as Chunk<DataType>['data'], shape: chunk.shape, stride: chunk.stride }
}

const DTYPE_BY_PROMOTED_ARRAY = new Map<Function, 'uint8' | 'uint16' | 'float32'>([
  [Uint8Array, 'uint8'],
  [Uint16Array, 'uint16'],
  [Float32Array, 'float32'],
])

const pipelineByMetaId = new Map<number, ReturnType<typeof create_codec_pipeline>>()
const metaByMetaId = new Map<number, CodecChunkMeta>()

function getPipeline(metaId: number): ReturnType<typeof create_codec_pipeline> {
  const pipeline = pipelineByMetaId.get(metaId)
  if (!pipeline) {
    throw new Error(`No pipeline for metaId ${metaId}. Send an 'init' message first.`)
  }
  return pipeline
}

/** `bytes=start-end` (inclusive) → `[start, end)`; `null` for any other form. */
function parseAbsoluteRange(header: string | null | undefined): { start: number; end: number } | null {
  const match = header?.match(/^bytes=(\d+)-(\d+)$/)
  if (!match) return null
  return { start: Number(match[1]), end: Number(match[2]) + 1 }
}

/**
 * How the bytes arrived, off the Resource Timing entry: `fromHttpCache` when
 * the response was served without network transfer, and the negotiated
 * protocol (`http/1.1` / `h2`). Both `null` when the entry is opaque —
 * cross-origin resources report zero sizes unless the server sends
 * `Timing-Allow-Origin` — so null means "cannot tell", not "not cached".
 */
interface TransportInfo {
  fromHttpCache: boolean | null
  protocol: string | null
  /** The entry was looked up (so a null protocol means "hidden", not "not asked"). */
  sampled?: boolean
}

const UNKNOWN_TRANSPORT: TransportInfo = Object.freeze({ fromHttpCache: null, protocol: null })

/**
 * The protocol is sampled for the first requests to each origin even with
 * timing off, so the window can say what the store speaks (`noteTransport`):
 * until one names a protocol, a handful of times at most. Per worker.
 */
const ORIGIN_SAMPLE_ATTEMPTS = 3
const originSamplesLeft = new Map<string, number>()

function shouldSampleTransport(baseUrl: string): boolean {
  const left = originSamplesLeft.get(baseUrl) ?? ORIGIN_SAMPLE_ATTEMPTS
  if (left <= 0) return false
  originSamplesLeft.set(baseUrl, left - 1)
  return true
}

function sampleTransport(baseUrl: string, responseUrl: string): TransportInfo {
  const info = transportInfoFor(responseUrl)
  if (info.protocol) originSamplesLeft.set(baseUrl, 0)
  return { ...info, sampled: true }
}

/**
 * Only called when the request asked for timing: `getEntriesByName` walks the
 * whole Resource Timing buffer, which is real per-chunk work on a worker that
 * is otherwise saturated with fetch + decode.
 */
function transportInfoFor(responseUrl: string): TransportInfo {
  try {
    const entries = performance.getEntriesByName(responseUrl) as PerformanceResourceTiming[]
    const entry = entries[entries.length - 1]
    if (!entry) return UNKNOWN_TRANSPORT
    const opaque = entry.transferSize === 0 && entry.decodedBodySize === 0
    return {
      fromHttpCache: opaque ? null : entry.transferSize === 0,
      protocol: entry.nextHopProtocol || null,
    }
  } catch {
    return UNKNOWN_TRANSPORT
  }
}

async function fetchChunkBytes(
  store: S3FetchConfig,
  path: `/${string}`,
  requestInit?: SerializedRequestInit,
  timing = false,
  signal?: AbortSignal,
): Promise<{ bytes: Uint8Array | undefined; transport: TransportInfo }> {
  const init: RequestInit = { ...(deserializeRequestInit(requestInit) ?? {}), signal }
  const response = await fetchS3Path(store, path, init)
  const sample = timing || shouldSampleTransport(store.baseUrl)

  if (response.status === 404) {
    return { bytes: undefined, transport: sample ? sampleTransport(store.baseUrl, response.url) : UNKNOWN_TRANSPORT }
  }

  if (response.status !== 200 && response.status !== 206) {
    throw new Error(`Unexpected response status ${response.status} ${response.statusText}`)
  }

  const body = new Uint8Array(await response.arrayBuffer())
  const transport = sample ? sampleTransport(store.baseUrl, response.url) : UNKNOWN_TRANSPORT

  // Sharded inner chunk: the main thread asked for `bytes=a-b` inside a shard.
  // A gateway that ignores Range answers 200 with the WHOLE shard — slice
  // locally rather than decode the shard's first bytes as this chunk.
  const range = parseAbsoluteRange(new Headers(init.headers).get('range'))
  if (range) {
    if (response.status === 200 && !response.headers.get('Content-Range')) {
      return { bytes: body.subarray(range.start, range.end), transport }
    }
    const expected = range.end - range.start
    if (body.byteLength !== expected) {
      throw new Error(
        `Ranged chunk read returned ${body.byteLength} bytes, expected ${expected} (${path})`,
      )
    }
  }

  return { bytes: body, transport }
}

interface FetchDecodeCommon {
  id: number
  store: S3FetchConfig
  path: `/${string}`
  metaId: number
  /** Piggybacked codec meta on this worker's FIRST request for a metaId —
   * replaces the separate serial `init` round-trip (cold-start cost). */
  meta?: CodecChunkMeta
  requestInit?: SerializedRequestInit
  textureFidelity?: TextureFidelity
  useSharedArrayBuffer?: boolean
  /** Main thread has `__ZARR_TIMING__` on: also read the Resource Timing
   * entry for transport info (`fromHttpCache` / `protocol`). Default false —
   * that lookup is per-chunk work that only feeds the opt-in log. */
  timing?: boolean
}

/** One inner chunk inside a coalesced shard range (absolute byte offsets). */
export interface FetchRangePart {
  offset: number
  length: number
}

type WorkerMessage =
  | { type: 'init'; id: number; metaId: number; meta: CodecChunkMeta }
  /** Abort the in-flight request `id` (its fetch, and the decode if it has
   * not started). Several requests share one worker now, so cancellation is
   * per request — the main thread never terminates a worker to cancel one. */
  | { type: 'cancel'; id: number }
  | (FetchDecodeCommon & { type: 'fetch_decode'; actualChunkShape?: number[] })
  | {
      /** Coalesced read, fetch half: ONE ranged GET covering `range`, cut
       * into the compressed bytes of each part. Decoding is a separate
       * `decode` request per part, so the parts of one GET spread over the
       * pool instead of queueing behind each other on this worker. */
      type: 'fetch_range'
      id: number
      store: S3FetchConfig
      path: `/${string}`
      requestInit?: SerializedRequestInit
      range: { offset: number; length: number }
      parts: FetchRangePart[]
    }
  | {
      /** Coalesced read, decode half: one part's compressed bytes in, one
       * decoded and promoted chunk out. */
      /** The compiled decompressors, from the window (`createDefaultWorker`). */
      type: 'codec_module'
      module: WebAssembly.Module
    }
  | {
      type: 'decode'
      id: number
      bytes: ArrayBuffer
      metaId: number
      meta?: CodecChunkMeta
      actualChunkShape?: number[]
      textureFidelity?: TextureFidelity
      useSharedArrayBuffer?: boolean
    }

interface DecodedPartMessage {
  promotedType: TextureCompatibleDataType | undefined
  textureBounds?: TextureChunkBounds
  data: ArrayBufferLike
  byteOffset: number
  byteLength: number
  shape: number[]
  stride: number[]
  timings: { decodeMs: number; reshapeMs: number; promoteMs: number }
}

function ensurePipeline(metaId: number, meta: CodecChunkMeta | undefined): void {
  if (meta && !pipelineByMetaId.has(metaId)) {
    metaByMetaId.set(metaId, meta)
    pipelineByMetaId.set(
      metaId,
      create_codec_pipeline({
        data_type: meta.data_type,
        shape: meta.chunk_shape,
        codecs: meta.codecs,
      }),
    )
  }
}

/** Decode + edge-fix + texture-promote one chunk's raw bytes. */
async function decodeOne(
  rawBytes: Uint8Array,
  metaId: number,
  actualChunkShape: number[] | undefined,
  textureFidelity: TextureFidelity,
  useSharedArrayBuffer: boolean,
): Promise<DecodedPartMessage> {
  const pipeline = getPipeline(metaId)
  const meta = metaByMetaId.get(metaId)
  if (!meta) {
    throw new Error(`No metadata registered for metaId ${metaId}`)
  }
  const decodeStartedAt = now()
  // Where the chunk is going to live anyway (a SharedArrayBuffer in its own
  // dtype), when that is known up front: the decompressor then writes there
  // and nothing below copies. See `decodeTarget.ts` for when it is not.
  const target = decodeTargetFor({
    dataType: meta.data_type,
    chunkShape: meta.chunk_shape,
    textureFidelity,
    useSharedArrayBuffer,
    isEdgeChunk: actualChunkShape !== undefined,
  })
  // Or, for a dtype that leaves here as float32 anyway, decode and widen in
  // one go (`widenTargetFor`); `null` back means "not this chunk", and the
  // ordinary decode below runs with nothing lost but the allocation.
  const widenTarget = target
    ? undefined
    : widenTargetFor({
        dataType: meta.data_type,
        chunkShape: meta.chunk_shape,
        textureFidelity,
        useSharedArrayBuffer,
        isEdgeChunk: actualChunkShape !== undefined,
      })
  const widened = widenTarget ? await pipeline.decodeWidened(rawBytes, widenTarget) : null
  let chunk = (widened ?? (await pipeline.decode(rawBytes, target))) as Chunk<DataType>
  const decodeMs = now() - decodeStartedAt

  const reshapeStartedAt = now()
  chunk = edgeChunkOf(
    chunk,
    actualChunkShape,
    useSharedArrayBuffer && keepsOwnDtype(meta.data_type, textureFidelity),
  )
  const reshapeMs = now() - reshapeStartedAt

  const promoteStartedAt = now()
  const promoted = promoteChunkForTexture(chunk, meta.data_type, textureFidelity, useSharedArrayBuffer)
  const promoteMs = now() - promoteStartedAt

  const dataView = promoted.chunk.data as unknown as {
    buffer: ArrayBuffer
    byteOffset: number
    byteLength: number
  }
  return {
    promotedType: promoted.promotedType,
    textureBounds: promoted.textureBounds,
    data: dataView.buffer,
    byteOffset: dataView.byteOffset,
    byteLength: dataView.byteLength,
    shape: promoted.chunk.shape,
    stride: promoted.chunk.stride,
    timings: { decodeMs, reshapeMs, promoteMs },
  }
}

/** Buffers that must be TRANSFERRED (non-shared) — deduped by identity. */
function transferListOf(parts: (DecodedPartMessage | null)[]): ArrayBufferLike[] {
  const out: ArrayBufferLike[] = []
  for (const part of parts) {
    if (!part) continue
    const buffer = part.data
    if (typeof SharedArrayBuffer !== 'undefined' && buffer instanceof SharedArrayBuffer) continue
    if (!out.includes(buffer)) out.push(buffer)
  }
  return out
}

/** In-flight fetch/decode requests by id — the target of `cancel`. */
const inFlight = new Map<number, AbortController>()

function beginRequest(id: number): AbortSignal {
  const controller = new AbortController()
  inFlight.set(id, controller)
  return controller.signal
}

// The decompressors are NOT loaded at spawn any more: the window compiles the
// wasm module once and posts it (`codec_module`, right behind the spawn), and
// this worker instantiates that. A chunk that arrives first makes the worker
// compile its own, as it always did.

ctx.onmessage = async (event: MessageEvent<WorkerMessage>) => {
  const msg = event.data

  if (msg.type === 'codec_module') {
    adoptNativeCodecModule(msg.module)
    // Instantiate now, in the idle time before the first task.
    warmCommonCodecs()
    return
  }

  if (msg.type === 'cancel') {
    // The request's own `finally` removes the entry; keeping it until then
    // lets the catch below tell an abort from a real failure.
    inFlight.get(msg.id)?.abort()
    return
  }

  try {
    if (msg.type === 'init') {
      metaByMetaId.set(msg.metaId, msg.meta)
      pipelineByMetaId.set(
        msg.metaId,
        create_codec_pipeline({
          data_type: msg.meta.data_type,
          shape: msg.meta.chunk_shape,
          codecs: msg.meta.codecs,
        }),
      )
      ctx.postMessage({ type: 'init_ok', id: msg.id })
      return
    }

    if (msg.type === 'fetch_decode') {
      const workerStartedAt = now()
      // Register a piggybacked meta (same effect as an `init` message).
      ensurePipeline(msg.metaId, msg.meta)
      getPipeline(msg.metaId)
      const signal = beginRequest(msg.id)
      const fetchStartedAt = now()
      const { bytes: rawBytes, transport } = await fetchChunkBytes(
        msg.store,
        msg.path,
        msg.requestInit,
        msg.timing === true,
        signal,
      )
      const fetchMs = now() - fetchStartedAt
      // Canceled while the bytes were in transit: the main thread already
      // dropped its pending entry, so decoding would only burn worker time.
      if (signal.aborted) return
      if (!rawBytes) {
        ctx.postMessage({
          type: 'fetch_decode_ok',
          id: msg.id,
          missing: true,
          timings: {
            fetchMs,
            decodeMs: 0,
            reshapeMs: 0,
            promoteMs: 0,
            totalMs: now() - workerStartedAt,
            ...transport,
          },
        })
        return
      }

      const part = await decodeOne(
        rawBytes,
        msg.metaId,
        msg.actualChunkShape,
        msg.textureFidelity ?? 'default',
        msg.useSharedArrayBuffer === true,
      )
      const message = {
        type: 'fetch_decoded' as const,
        id: msg.id,
        promotedType: part.promotedType,
        textureBounds: part.textureBounds,
        data: part.data,
        byteOffset: part.byteOffset,
        byteLength: part.byteLength,
        shape: part.shape,
        stride: part.stride,
        timings: {
          fetchMs,
          ...part.timings,
          totalMs: now() - workerStartedAt,
          ...transport,
        },
      }
      ctx.postMessage(message, transferListOf([part]))
      return
    }

    if (msg.type === 'fetch_range') {
      const init = deserializeRequestInit(msg.requestInit) ?? {}
      const headers = new Headers(init.headers)
      headers.set('Range', `bytes=${msg.range.offset}-${msg.range.offset + msg.range.length - 1}`)
      const signal = beginRequest(msg.id)
      const fetchStartedAt = now()
      // Transport info always: it is one lookup per GET here, not per chunk,
      // and it is what tells an HTTP/1.1 connection cap from a slow store.
      const { bytes: body, transport } = await fetchChunkBytes(
        msg.store,
        msg.path,
        {
          ...msg.requestInit,
          headers: Array.from(headers.entries()),
        },
        true,
        signal,
      )
      const fetchMs = now() - fetchStartedAt
      if (signal.aborted) return
      if (!body) {
        // The shard vanished between index read and chunk read: every part
        // is missing (fill) — the caller treats it like a 404 per chunk.
        ctx.postMessage({ type: 'fetch_range_ok', id: msg.id, parts: null, timings: { fetchMs, ...transport } })
        return
      }
      // Each part gets its OWN buffer: they are transferred on to different
      // workers, and a transferred buffer cannot be shared.
      const parts = msg.parts.map((part) => {
        const start = part.offset - msg.range.offset
        const slice = body.slice(start, start + part.length)
        if (slice.byteLength !== part.length) {
          throw new Error(
            `Coalesced read short: part at ${part.offset} wanted ${part.length} bytes, got ${slice.byteLength} (${msg.path})`,
          )
        }
        return slice.buffer
      })
      ctx.postMessage({ type: 'fetch_range_ok', id: msg.id, parts, timings: { fetchMs, ...transport } }, parts)
      return
    }

    if (msg.type === 'decode') {
      ensurePipeline(msg.metaId, msg.meta)
      const signal = beginRequest(msg.id)
      const part = await decodeOne(
        new Uint8Array(msg.bytes),
        msg.metaId,
        msg.actualChunkShape,
        msg.textureFidelity ?? 'default',
        msg.useSharedArrayBuffer === true,
      )
      if (signal.aborted) return
      ctx.postMessage({ type: 'decode_ok', id: msg.id, part }, transferListOf([part]))
      return
    }
  } catch (error) {
    // A canceled request's rejection is expected (its fetch was aborted) and
    // the main thread no longer listens for this id — stay silent.
    if (inFlight.get(msg.id)?.signal.aborted) return
    ctx.postMessage({
      type: 'init_ok',
      id: msg.id,
      error: error instanceof Error ? error.message : String(error),
    })
  } finally {
    inFlight.delete(msg.id)
  }
}
