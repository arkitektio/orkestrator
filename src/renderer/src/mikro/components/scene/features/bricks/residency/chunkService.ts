import type { Chunk, DataType } from "zarrita";
import {
  chunkCacheKeyFor,
  getChunkGroupWorker,
  getChunkWorker,
  readArrayMetadataCached,
  type ArrayMetadata,
} from "@/core/data/zarr/runner/index";
import { workerPool } from "@/core/data/zarr/pool/sharedWorkerPool";
import { TaskPriority } from "@/core/data/zarr/pool/types";
import type { SharedChunkCache } from "@/core/data/zarr/caches/sharedChunkCache";
import type { ChunkCache } from "@/core/data/zarr/runner/types";
import { chunkFidelityForDtype } from "../octree/atlasFormat";
import { ChunkRefRegistry } from "../octree/chunkRefRegistry";
import type { BrickSystemStats } from "./residencyTypes";
import { forgetScene, setSceneVisible } from "./sceneDecodeBudget";

/** How many chunk keys `bytesDecoded` dedupes over (a few scenes' working sets). */
const COUNTED_CHUNK_KEYS_CAP = 8192;

export type ZarrArrayHandle = Parameters<typeof getChunkWorker>[0];

/**
 * The browser's own queue, beside ours. `priority` (the number) orders tasks
 * in the worker pool; this is the Fetch priority hint the request itself
 * carries — which of the requests ALREADY handed to the network goes out
 * first, and the stream priority an HTTP/2 server is told. On-screen bricks
 * ask `high`, anything fetched ahead of need (the margin band, halo refines,
 * the adjacent-slab prefetch) `low`, so a prefetch burst never sits in front
 * of a brick the user is looking at.
 *
 * A chunk already in flight keeps the hint it was sent with: a later, more
 * urgent subscriber raises its pool priority, not its request's.
 */
export type NetworkPriority = "high" | "low" | "auto";

const NETWORK_OPTS: Record<NetworkPriority, { priority: NetworkPriority } | undefined> = {
  high: { priority: "high" },
  low: { priority: "low" },
  auto: undefined,
};
const networkOpts = (network: NetworkPriority) => NETWORK_OPTS[network] as never;

/**
 * The residency manager's decoded-chunk layer — the closed field set that IS
 * the P8/P10 mechanism (OCTREE_RENDERER.md §2.8): its view of the window's
 * one shared, byte-budgeted chunk cache (`sceneDecodeBudget`), in-flight sharing (one decode per chunk however many bricks want
 * it), per-chunk referrer counting with last-referrer cancellation, the
 * dispose-scoped abort, first-seen-honest `bytesDecoded`, and the sync
 * probe's chunk-key encoders + single-entry memo.
 *
 * Owned by one `BrickResidencyManager`; it writes the manager's `stats`
 * object directly (`bytesDecoded`, `rangeRequests`, `cancelledDecodes`).
 */
export class ChunkService {
  /** This scene's view of the shared cache: reads every entry, writes its own. */
  private readonly cache: ChunkCache;
  /** Per store: the array metadata the probe path keys the chunk cache with
   * (encoder + sharding layout); `null` while resolving. */
  private readonly chunkKeyEncoders = new Map<string, ArrayMetadata | null>();
  /** Single-entry memo for the sync chunk-cache probe: consecutive march
   * steps overwhelmingly read the SAME decoded chunk, so the last one is
   * kept keyed by its FULL zarr chunk coords — a hit skips the cache-key
   * string build and the LRU mutation entirely (≈256×/frame during a 3D
   * hover). Safe without invalidation: decoded chunks are immutable and any
   * slice/dim change alters the coord tuple, which is compared in full. */
  private lastChunkRead: {
    storeId: string;
    coords: number[];
    chunk: Chunk<DataType>;
  } | null = null;
  /** Scratch for the probe's coord tuple (avoids a per-sample allocation).
   * Filled by the caller, consumed synchronously by `cachedChunkSync`. */
  readonly coordsScratch: number[] = [];
  /** In-flight decoded-chunk promises, shared across bricks: without this,
   * N concurrent bricks touching the same plane chunk decode it N times
   * (observed 73× fetch amplification on plane-chunked SPIM data). */
  private readonly inFlightChunks = new Map<string, Promise<Chunk<DataType>>>();
  /** Per-in-flight-chunk abort: fired ONLY when the last referring brick
   * releases (see chunkRefs) — the worker pool then cancels the task if it
   * is still QUEUED, while a started task ignores it and finishes into the
   * cache. Entries live exactly as long as their inFlightChunks entry. */
  private readonly inFlightChunkAborts = new Map<string, AbortController>();
  /** Each in-flight chunk's live priority, keyed by its abort controller so
   * it lives exactly as long as that entry with no bookkeeping of its own. */
  private readonly chunkPriorities = new WeakMap<AbortController, TaskPriority>();
  /** Which live bricks need which in-flight chunk (`features/bricks/octree/chunkRefRegistry`). */
  private readonly chunkRefs = new ChunkRefRegistry();
  /** Chunk fetches outlive individual brick aborts (shared!); this cancels
   * them all on dispose. */
  private readonly fetchAbort = new AbortController();
  /** Chunk keys already counted toward bytesDecoded. Bounded: past the cap
   * the oldest key is forgotten (its chunk has long left the byte-budgeted
   * cache, so a re-decode counting again is the truer figure), where an
   * unbounded set grew by one key per chunk ever decoded for the scene's life. */
  private readonly countedChunkKeys = new Set<string>();
  /** Stores whose chunk-key metadata read failed at least once (one warning). */
  private readonly warnedEncoderStores = new Set<string>();

  constructor(
    private readonly stats: BrickSystemStats,
    private readonly shared: SharedChunkCache,
  ) {
    this.cache = shared.view(this);
    setSceneVisible(this, true);
  }

  /** Bytes of the shared cache this scene's decodes hold. */
  get sizeBytes(): number {
    return this.shared.ownerSizeBytes(this);
  }

  /** On screen or not: a hidden scene takes no share of the decode budget. */
  setVisible(visible: boolean): void {
    setSceneVisible(this, visible);
  }

  /** The resolved metadata for a store (undefined = never asked, null =
   * resolving). */
  metadataFor(storeId: string): ArrayMetadata | null | undefined {
    return this.chunkKeyEncoders.get(storeId);
  }

  /**
   * Resolve a store's zarr chunk-key encoder for the SYNC chunk-cache probe.
   * `sampleChunkCacheSync` cannot await, so the encoder must be resolved ahead
   * of the first probe — `ensurePool` warms every level eagerly (the metadata
   * is already in `readArrayMetadataCached`'s cache from the brick fetches, so
   * this is a microtask, not a network read). Failure schedules a retry on the
   * next call and warns once per store.
   */
  warmChunkKeyEncoder(storeId: string, arr: ZarrArrayHandle): void {
    if (this.chunkKeyEncoders.has(storeId)) return;
    this.chunkKeyEncoders.set(storeId, null); // resolving
    void readArrayMetadataCached(arr)
      .then((meta) => this.chunkKeyEncoders.set(storeId, meta))
      .catch((error) => {
        this.chunkKeyEncoders.delete(storeId); // retry on the next probe
        if (!this.warnedEncoderStores.has(storeId)) {
          this.warnedEncoderStores.add(storeId);
          console.warn(`[bricks] chunk-key metadata read failed for store ${storeId}`, error);
        }
      });
  }

  /**
   * The decoded chunk at `coords` (full zarr chunk coords, dims order) if it
   * is in the cache RIGHT NOW — never fetches. Null when the store cannot be
   * resolved, its encoder is still resolving (kicked off here if it was never
   * asked for), or the chunk was evicted.
   */
  cachedChunkSync(
    storeId: string,
    coords: readonly number[],
    getArray: (storeId: string) => ZarrArrayHandle,
  ): Chunk<DataType> | null {
    const memo = this.lastChunkRead;
    if (
      memo &&
      memo.storeId === storeId &&
      memo.coords.length === coords.length &&
      memo.coords.every((v, d) => v === coords[d])
    ) {
      return memo.chunk; // hot path: no key build, no LRU touch
    }
    let arr: ZarrArrayHandle;
    try {
      arr = getArray(storeId);
    } catch {
      return null;
    }
    const encoder = this.chunkKeyEncoders.get(storeId);
    if (encoder === undefined) {
      // Fallback only — ensurePool warms every level's encoder eagerly, so
      // this fires just for pools created before the warm-up (or after a
      // metadata failure scheduled a retry).
      this.warmChunkKeyEncoder(storeId, arr);
      return null;
    }
    if (encoder === null) return null; // metadata still resolving
    const chunk = this.cache.get(chunkCacheKeyFor(arr, encoder, coords as number[]));
    if (!chunk) return null;
    this.lastChunkRead = { storeId, coords: coords.slice(), chunk };
    return chunk;
  }

  /**
   * `chunkKey` is wanted at `priority` now. A chunk already in flight keeps
   * the priority of whoever started it — a background halo or t±1 prefetch
   * (−1), or a plan generations old — and a brick that joins it inherits
   * that, behind every newer task in the pool. Raising moves its still-queued
   * tasks up; a no-op for anything not in flight, or already as urgent.
   */
  raisePriority(chunkKey: string, priority: number): void {
    const abort = this.inFlightChunkAborts.get(chunkKey);
    if (abort) this.chunkPriorities.get(abort)?.raise(priority);
  }

  /** Register `owner` (one fetch INVOCATION) as a referrer of `chunkKey`. */
  acquireRef(chunkKey: string, owner: string): void {
    this.chunkRefs.acquire(chunkKey, owner);
  }

  /**
   * Dead-queue cancellation: `owner` no longer needs `chunkKey`. When it was
   * the LAST referrer, the chunk's per-chunk abort fires — a still-QUEUED
   * task is cancelled outright (the wasted work this exists to reclaim); a
   * started one has its fetch cancelled per request, and a decode already
   * running finishes into the cache. Only the last referrer does this: never
   * abort a decode another brick still waits on — that was the 13×
   * amplification bug. Happy-path releases are no-ops: the chunk promise
   * already settled and cleared its entry.
   */
  releaseRef(chunkKey: string, owner: string): void {
    if (this.chunkRefs.release(chunkKey, owner)) {
      const chunkAbort = this.inFlightChunkAborts.get(chunkKey);
      if (chunkAbort) {
        chunkAbort.abort();
        this.stats.cancelledDecodes += 1;
      }
    }
  }

  /**
   * Grouped twin of `fetchChunkShared` for a brick's chunk set: the same
   * per-chunk in-flight sharing and per-chunk abort bookkeeping, but chunks
   * not already in flight go through `getChunkGroupWorker`, which coalesces
   * near-adjacent inner chunks of one shard into a single ranged GET — also
   * ACROSS bricks dispatched in the same tick (`shardRunBatch.ts`), which is
   * why `rangeRequests` accumulates (`onDispatch` fires per flushed batch,
   * each physical request attributed once scene-wide). Returns one promise
   * per coordinate, in order.
   */
  fetchChunksShared(
    arr: ZarrArrayHandle,
    storeId: string,
    coordsList: number[][],
    priority: number,
    network: NetworkPriority = "auto",
  ): Promise<Chunk<DataType>>[] {
    const out: Promise<Chunk<DataType>>[] = new Array(coordsList.length);
    const fresh: { index: number; key: string; abort: AbortController }[] = [];
    for (let i = 0; i < coordsList.length; i++) {
      const key = `${storeId}:${coordsList[i].join(",")}`;
      const existing = this.inFlightChunks.get(key);
      if (existing) {
        const existingAbort = this.inFlightChunkAborts.get(key);
        if (!existingAbort || !existingAbort.signal.aborted) {
          if (existingAbort) this.chunkPriorities.get(existingAbort)?.raise(priority);
          out[i] = existing;
          continue;
        }
        this.inFlightChunks.delete(key);
        this.inFlightChunkAborts.delete(key);
      }
      const abort = new AbortController();
      this.inFlightChunkAborts.set(key, abort);
      this.chunkPriorities.set(abort, new TaskPriority(priority));
      fresh.push({ index: i, key, abort });
    }
    if (fresh.length === 0) return out;

    const promises = getChunkGroupWorker(
      arr,
      fresh.map((entry) => coordsList[entry.index]),
      {
        pool: workerPool,
        priority,
        opts: networkOpts(network),
        signal: this.fetchAbort.signal,
        signals: fresh.map((entry) => entry.abort.signal),
        priorityRefs: fresh.map((entry) => this.chunkPriorities.get(entry.abort)),
        useSharedArrayBuffer: true,
        cache: this.cache,
        textureFidelity: chunkFidelityForDtype(arr.dtype),
        onDispatch: (tasks) => {
          this.stats.rangeRequests += tasks;
        },
      },
    );
    fresh.forEach((entry, j) => {
      const promise: Promise<Chunk<DataType>> = promises[j]
        .then((chunk) => {
          this.countDecoded(entry.key, chunk);
          return chunk as Chunk<DataType>;
        })
        .finally(() => {
          if (this.inFlightChunks.get(entry.key) === promise) {
            this.inFlightChunks.delete(entry.key);
            this.inFlightChunkAborts.delete(entry.key);
          }
        });
      this.inFlightChunks.set(entry.key, promise);
      out[entry.index] = promise;
    });
    return out;
  }

  /**
   * Decoded-chunk fetch with in-flight sharing: every brick wanting the same
   * chunk awaits ONE decode. Deliberately not bound to a brick's abort
   * signal — a shared result may still serve other bricks (or the cache);
   * the dispose-scoped signal cancels everything.
   */
  fetchChunkShared(
    arr: ZarrArrayHandle,
    storeId: string,
    chunkCoords: number[],
    priority: number,
    network: NetworkPriority = "auto",
  ): Promise<Chunk<DataType>> {
    const key = `${storeId}:${chunkCoords.join(",")}`;
    const existing = this.inFlightChunks.get(key);
    if (existing) {
      // NEVER hand out a DOOMED entry: a brick abort fires the per-chunk
      // controller synchronously and then synchronously starts replacement
      // fetches (finally → startNextFetches), all BEFORE the cancelled
      // promise's own async cleanup has removed it from this map. A new
      // subscriber to that promise inherits the rejection and its brick
      // stays unloaded until the next replan — the "sometimes doesn't load /
      // loads seconds later" regression. An aborted entry is cleared here
      // and the fetch re-issued fresh.
      const existingAbort = this.inFlightChunkAborts.get(key);
      if (!existingAbort || !existingAbort.signal.aborted) {
        if (existingAbort) this.chunkPriorities.get(existingAbort)?.raise(priority);
        return existing;
      }
      this.inFlightChunks.delete(key);
      this.inFlightChunkAborts.delete(key);
    }

    // Per-chunk abort on top of the dispose-scoped one: fired only when the
    // LAST referring brick releases this chunk (fetchBrick's finally). The
    // worker runner's abort path cancels the task if still queued; a started
    // task ignores the cancellation and its decode lands in the cache.
    const chunkAbort = new AbortController();
    this.inFlightChunkAborts.set(key, chunkAbort);
    const livePriority = new TaskPriority(priority);
    this.chunkPriorities.set(chunkAbort, livePriority);
    const promise = getChunkWorker(arr, chunkCoords, {
      pool: workerPool,
      priority,
      opts: networkOpts(network),
      priorityRef: livePriority,
      signal: AbortSignal.any([this.fetchAbort.signal, chunkAbort.signal]),
      useSharedArrayBuffer: true,
      cache: this.cache,
      // ARRAY-level representation (dtype + orkestrator.raw16): every scene
      // fetch of this array must agree, because the cache key and the
      // in-flight key above carry no fidelity component.
      textureFidelity: chunkFidelityForDtype(arr.dtype),
    })
      .then((chunk) => {
        this.countDecoded(key, chunk);
        return chunk as Chunk<DataType>;
      })
      .finally(() => {
        // Identity-guarded: a doomed entry may already have been REPLACED by
        // a fresh fetch (the branch above). Unconditional deletes here tore
        // down the replacement's dedup + cancellation entries.
        if (this.inFlightChunks.get(key) === promise) {
          this.inFlightChunks.delete(key);
          this.inFlightChunkAborts.delete(key);
        }
      });
    this.inFlightChunks.set(key, promise);
    return promise;
  }

  /** Count a decode toward `bytesDecoded` once per chunk key (bounded set). */
  private countDecoded(key: string, chunk: Chunk<DataType>): void {
    if (this.countedChunkKeys.has(key)) return;
    if (this.countedChunkKeys.size >= COUNTED_CHUNK_KEYS_CAP) {
      const oldest = this.countedChunkKeys.values().next().value;
      if (oldest !== undefined) this.countedChunkKeys.delete(oldest);
    }
    this.countedChunkKeys.add(key);
    this.stats.bytesDecoded += (chunk.data as { byteLength?: number }).byteLength ?? 0;
  }

  /** Cancel every chunk fetch, drop the in-flight bookkeeping and free this
   * scene's chunks (a decode still finishing is not cached). */
  dispose(): void {
    this.shared.release(this);
    forgetScene(this);
    this.fetchAbort.abort();
    this.inFlightChunks.clear();
    this.inFlightChunkAborts.clear();
    this.chunkRefs.clear();
    this.countedChunkKeys.clear();
    this.lastChunkRead = null;
  }
}
