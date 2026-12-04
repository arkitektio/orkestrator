import type { Readable } from "zarrita";
import { describe, expect, it } from "vitest";
import { getStoreId } from "./get-worker";

const store = (cacheIdentity?: string) => ({ get: async () => undefined, cacheIdentity }) as unknown as Readable;

describe("getStoreId", () => {
  it("is one namespace per store OBJECT by default", () => {
    const a = store();
    const b = store();
    expect(getStoreId(a)).toBe(getStoreId(a));
    expect(getStoreId(a)).not.toBe(getStoreId(b));
  });

  it("is shared by stores that declare the same content", () => {
    // The quad view's panels each build their own store over the same array.
    const a = store("scene-image:https://data/:bucket/key.zarr");
    const b = store("scene-image:https://data/:bucket/key.zarr");
    const other = store("scene-image:https://data/:bucket/other.zarr");
    expect(getStoreId(a)).toBe(getStoreId(b));
    expect(getStoreId(a)).not.toBe(getStoreId(other));
  });

  it("never lets a declared identity meet an object id", () => {
    const anonymous = store();
    const anonymousId = getStoreId(anonymous);
    // An identity spelled like an object id is still its own namespace.
    expect(getStoreId(store(anonymousId))).not.toBe(anonymousId);
    expect(getStoreId(store(""))).not.toBe(getStoreId(store("")));
  });
});
