/**
 * Where a decoded chunk lands.
 *
 * A chunk used to be copied twice after it was decompressed: the codec copied
 * it out of its wasm heap into a fresh array, and the worker copied that into
 * the SharedArrayBuffer the chunk cache and the repack workers read. For a
 * chunk that keeps its own dtype the second buffer IS the first one's
 * destination, so the worker now allocates it up front and the codec writes
 * straight into it (`codec-pipeline.ts` `decode(bytes, out)`,
 * `patches/numcodecs@0.3.2.patch`).
 *
 * Pure and worker-free so it can be tested: `codec-worker.ts` is the caller.
 */

import type { Chunk, DataType } from 'zarrita'

import { canWidenNatively } from '../../codecs/wasmCodecs.js'
import { decodedChunkByteLength } from './codec-pipeline.js'
import { createBuffer, get_strides } from './util.js'

type Fidelity = 'default' | 'low' | 'high' | 'raw16' | 'exact'

/**
 * Whether a chunk of this dtype leaves the worker in its OWN dtype at this
 * fidelity — the mirror of `promoteChunkForTexture` in `codec-worker.ts`,
 * which decides from the decoded array's class. Everything else is widened to
 * float32 (or rescaled, for 'low'/'high') into a buffer of another size, and
 * decoding into a shared buffer first would only add an allocation.
 *
 * Erring here is safe in both directions: a wrong `true` costs the copy this
 * module exists to avoid, a wrong `false` is the old path.
 */
export function keepsOwnDtype(dataType: DataType, fidelity: Fidelity): boolean {
  if (fidelity === 'exact') return true
  if (fidelity === 'low' || fidelity === 'high') return false
  if (dataType === 'uint8' || dataType === 'float32') return true
  return fidelity === 'raw16' && dataType === 'uint16'
}

/**
 * The buffer to decode into, or `undefined` to let the codec allocate.
 *
 * Only a SHARED buffer is worth handing over (a plain one is transferred to
 * the main thread as it is), only when the chunk keeps its dtype, and not for
 * an edge chunk: that one is cut down to its real extent afterwards
 * (`edgeChunkOf`), and the cut is what goes into the shared buffer.
 */
export function decodeTargetFor(input: {
  dataType: DataType
  chunkShape: readonly number[]
  textureFidelity: Fidelity
  useSharedArrayBuffer: boolean
  isEdgeChunk: boolean
}): Uint8Array | undefined {
  if (!input.useSharedArrayBuffer || input.isEdgeChunk) return undefined
  if (typeof SharedArrayBuffer === 'undefined') return undefined
  if (!keepsOwnDtype(input.dataType, input.textureFidelity)) return undefined
  const byteLength = decodedChunkByteLength(input.dataType, input.chunkShape)
  if (byteLength === null || byteLength === 0) return undefined
  return new Uint8Array(createBuffer(byteLength, true))
}

/**
 * The float32 buffer to decode-and-widen into, or `undefined`.
 *
 * At the default fidelity every dtype but uint8 and float32 leaves the worker
 * widened to float32 (`promoteChunkForTexture`). That was three passes over
 * the chunk: decompress, copy out of the wasm heap, and widen into the
 * shared buffer — the last one element at a time, which is how V8 writes a
 * converting `set` into a SharedArrayBuffer (measured: 3.6 ms per 8 M int16
 * against 0.7 ms into a plain buffer). The native build widens on its own
 * heap, vectorized, and the shared buffer receives a plain copy
 * (`codec-pipeline.ts` `decodeWidened`). Not for an edge chunk (cut down
 * first, see `edgeChunkOf`) and not for dtypes the build does not widen
 * (64-bit integers, bool): those take the old path.
 */
export function widenTargetFor(input: {
  dataType: DataType
  chunkShape: readonly number[]
  textureFidelity: Fidelity
  useSharedArrayBuffer: boolean
  isEdgeChunk: boolean
}): Float32Array | undefined {
  if (input.textureFidelity !== 'default' || input.isEdgeChunk) return undefined
  if (!canWidenNatively(input.dataType)) return undefined
  const elements = input.chunkShape.reduce((count, extent) => count * extent, 1)
  if (!(elements > 0)) return undefined
  const shared = input.useSharedArrayBuffer && typeof SharedArrayBuffer !== 'undefined'
  return new Float32Array(createBuffer(elements * Float32Array.BYTES_PER_ELEMENT, shared))
}

type NumericArray = {
  readonly length: number
  subarray(begin: number, end: number): NumericArray
  set(source: NumericArray, offset: number): void
}

/**
 * A chunk on the array's far edge is STORED at the full chunk shape; only its
 * `actualChunkShape` corner is data. Returns that corner as a chunk of its
 * own (C order), or the chunk re-labelled when it already has that many
 * elements. `shared` puts the corner in a SharedArrayBuffer, so it is not
 * copied a second time on its way out of the worker — pass it only when the
 * chunk keeps its dtype (`keepsOwnDtype`).
 */
export function edgeChunkOf<D extends DataType>(
  chunk: Chunk<D>,
  actualChunkShape: number[] | undefined,
  shared: boolean,
): Chunk<D> {
  if (!actualChunkShape) return chunk
  const expectedElements = actualChunkShape.reduce((a, b) => a * b, 1)
  const source = chunk.data as unknown as NumericArray & {
    constructor: { new (buffer: ArrayBufferLike): NumericArray; BYTES_PER_ELEMENT: number }
  }
  if (source.length === expectedElements) {
    return { data: chunk.data, shape: actualChunkShape, stride: get_strides(actualChunkShape, 'C') }
  }
  if (source.length < expectedElements || expectedElements === 0) return chunk

  const Ctr = source.constructor
  const destination = new Ctr(
    createBuffer(
      expectedElements * Ctr.BYTES_PER_ELEMENT,
      shared && typeof SharedArrayBuffer !== 'undefined',
    ),
  )
  copyCorner(source, get_strides(chunk.shape, 'C'), destination, actualChunkShape)
  return {
    data: destination as unknown as Chunk<D>['data'],
    shape: actualChunkShape,
    stride: get_strides(actualChunkShape, 'C'),
  }
}

/** Copy the `shape` corner of a C-ordered array, one innermost run at a time. */
function copyCorner(
  source: NumericArray,
  sourceStrides: readonly number[],
  destination: NumericArray,
  shape: readonly number[],
): void {
  const rank = shape.length
  if (rank === 0) return
  const run = shape[rank - 1]
  const index = new Array<number>(rank - 1).fill(0)
  let written = 0
  for (;;) {
    let offset = 0
    for (let d = 0; d < rank - 1; d++) offset += index[d] * sourceStrides[d]
    destination.set(source.subarray(offset, offset + run), written)
    written += run
    // Advance the outer index, last outer axis fastest (C order).
    let d = rank - 2
    for (; d >= 0; d--) {
      if (++index[d] < shape[d]) break
      index[d] = 0
    }
    if (d < 0) return
  }
}
