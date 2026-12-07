import type { Chunk, DataType } from "zarrita";
import type { ChunkCache } from "../runner/types";

/** `owner` is charged the bytes; `users` are the other owners that read or
 * wrote the same key and keep the entry alive when `owner` is released. */
type Entry = { chunk: Chunk<DataType>; owner: object; users: Set<object> | null; bytes: number };

const byteLengthOf = (chunk: Chunk<DataType>): number => (chunk.data as { byteLength?: number }).byteLength ?? 0;

/**
 * One byte-bounded LRU of decoded chunks that several owners share — every
 * open scene, where each used to own a cache of the full size, so four warm
 * scene tabs could pin four times the budget.
 *
 * Each owner reads and writes through its own `view`: reads see every entry,
 * writes are tagged with the owner. One budget for all, evicted least
 * recently used: an owner that stops reading (a hidden scene) is evicted
 * first, with no coordination. `release(owner)` drops what the owner wrote
 * and refuses its later writes (a decode still in flight when its scene
 * closed).
 *
 * Owners CAN meet on a key: a store with a `cacheIdentity` (the scene's image
 * stores) keys its chunks by the array, not by the store object, so the quad
 * view's four panels — four scopes, four stores over the same arrays — read
 * each other's chunks instead of decoding them again. An entry therefore
 * remembers everyone who read or wrote it: it is charged to one owner, and
 * when that owner is released it passes to another user rather than being
 * dropped under a panel that is still drawing it.
 */

export class SharedChunkCache {
  private readonly entries = new Map<string, Entry>();
  private readonly ownerBytes = new Map<object, number>();
  private readonly released = new WeakSet<object>();
  private bytes = 0;

  constructor(private readonly maxBytes: number) {}

  /** The cache as `owner` uses it: the shape `getChunkWorker` takes as `cache`. */
  view(owner: object): ChunkCache {
    return {
      get: (key) => this.get(key, owner),
      set: (key, value) => this.set(key, value, owner),
    };
  }

  /** `reader`, when given, becomes a user of the entry it hits. */
  get(key: string, reader?: object): Chunk<DataType> | undefined {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    this.entries.delete(key);
    this.entries.set(key, entry);
    if (reader && reader !== entry.owner && !this.released.has(reader)) {
      (entry.users ??= new Set()).add(reader);
    }
    return entry.chunk;
  }

  set(key: string, chunk: Chunk<DataType>, owner: object): void {
    if (this.released.has(owner)) return;
    const existing = this.entries.get(key);
    // Whoever else uses this key keeps using it: a second panel decoding the
    // same chunk must not take the first panel's claim away.
    let users: Set<object> | null = null;
    if (existing) {
      users = existing.users;
      if (existing.owner !== owner) (users ??= new Set()).add(existing.owner);
      users?.delete(owner);
      this.remove(key, existing);
    }
    const entry: Entry = { chunk, owner, users: users && users.size > 0 ? users : null, bytes: byteLengthOf(chunk) };
    this.entries.set(key, entry);
    this.charge(owner, entry.bytes);
    this.bytes += entry.bytes;

    for (const [candidateKey, candidate] of this.entries) {
      if (this.bytes <= this.maxBytes || candidateKey === key) break;
      this.remove(candidateKey, candidate);
    }
  }

  /**
   * Drop everything only `owner` used; its later writes are ignored. An entry
   * another owner also uses stays, charged to that owner from now on.
   */
  release(owner: object): void {
    this.released.add(owner);
    for (const [key, entry] of this.entries) {
      if (entry.owner !== owner) {
        entry.users?.delete(owner);
        continue;
      }
      const heir = entry.users?.values().next().value as object | undefined;
      if (heir === undefined) {
        this.remove(key, entry);
        continue;
      }
      entry.users!.delete(heir);
      if (entry.users!.size === 0) entry.users = null;
      entry.owner = heir;
      this.charge(heir, entry.bytes);
    }
    this.ownerBytes.delete(owner);
  }

  /** Bytes held for every owner together. */
  get sizeBytes(): number {
    return this.bytes;
  }

  /** Bytes charged to `owner` that are still held. */
  ownerSizeBytes(owner: object): number {
    return this.ownerBytes.get(owner) ?? 0;
  }

  private charge(owner: object, bytes: number): void {
    this.ownerBytes.set(owner, (this.ownerBytes.get(owner) ?? 0) + bytes);
  }

  private remove(key: string, entry: Entry): void {
    this.entries.delete(key);
    this.bytes -= entry.bytes;
    const left = (this.ownerBytes.get(entry.owner) ?? 0) - entry.bytes;
    if (left > 0) this.ownerBytes.set(entry.owner, left);
    else this.ownerBytes.delete(entry.owner);
  }
}
