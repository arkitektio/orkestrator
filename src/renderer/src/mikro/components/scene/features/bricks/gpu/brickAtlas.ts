import * as THREE from "three";
import {
  atlasBytesPerVoxel,
  atlasChannelsPerTexel,
  atlasKindForDtype,
  atlasSlotDepth,
  type AtlasKind,
} from "../octree/atlasFormat";
import type { BrickArray } from "../octree/brickRepack";
import type { BrickSpec } from "../octree/brickSpec";
import type { Vec3 } from "../../../platform/coords/levelGeometry";
import { uploadTexSubImage3D } from "./texSubImage3d";
import { withGpuErrorScopes, type SceneRenderer } from "../../../platform/gpu/sceneRenderer";
import { syncAtlasNodes } from "./atlasNodes";

/**
 * The brick pool's GPU side: one big `Data3DTexture` per (layer, mode)
 * holding fixed-size slots. A slot stores one brick's `stored` voxels with
 * its channel slabs stacked along z (slot depth = stored.z × channelCount).
 *
 * There is NO CPU backing mirror (roadmap R3): every atlas byte used to
 * exist twice — VRAM plus the JS-heap array the Data3DTexture was built
 * over — which on unified-memory machines doubled the real footprint. Probes
 * read every brick through the decoded-chunk cache (`sampleChunkCacheSync` —
 * the path GPU-repacked bricks, the MAJORITY on this WebGPU-only build, have
 * always used), and a lost device restores by refetch (the chunk cache is
 * warm, so it is a repack, not a network storm). The eager mirror that
 * `orkestrator.atlasMirror` once restored is deleted (OCTREE_RENDERER.md §6.9).
 */

export type BrickAtlas = {
  texture: THREE.Data3DTexture;
  kind: AtlasKind;
  /** Channel slabs packed into one texel: 4 for rgba8, else 1 — the shader's
   * tap selects `slab mod channelsPerTexel` and offsets z by
   * `floor(slab / channelsPerTexel)` slab depths (`shaderspec/atlasTap.ts`). */
  channelsPerTexel: number;
  /** Texels one slot occupies ([stored.x, stored.y, stored.z × ceil(channels / channelsPerTexel)]). */
  slotSize: Vec3;
  slotGrid: Vec3;
  capacity: number;
  /** Texture extents in texels. */
  size: Vec3;
  /** Hardware-normalization factor (255 for R8, 65535 for R16F, 1 for R32F). */
  dataScale: number;
  /** GPU allocation size in bytes (texels × bytes/voxel) — the budget number
   * and, with no CPU mirror, the whole footprint. */
  byteLength: number;
  /** The largest grid this atlas may reach (`maxSlotGrid`). It grows in z
   * only (`growBrickAtlas`), so its own ceiling is `gx·gy·maxSlots[2]`. */
  maxSlots: Vec3;
  /** How the texture was made, so a grown one is made the same way. */
  textureOptions: AtlasTextureOptions;
};

/**
 * `texture`, `slotGrid`, `capacity`, `size` and `byteLength` CHANGE when the
 * atlas grows. Read them from the atlas each time; never keep a copy (the
 * materials read them through `atlasNodes.ts`, the repack and upload paths
 * look the texture up when they encode).
 */

export type AtlasTextureOptions = {
  kind: AtlasKind;
  filter: "linear" | "nearest";
  /** r32f + GPU repack: the texture is also a storage binding (P23). */
  computeStorage: boolean;
};

/**
 * Factor `desiredSlots` into a slot grid that fits the texture-extent caps and
 * NEVER exceeds the requested slot count.
 *
 * The rectangular grid used to be built by rounding UP (`ceil(wanted / gx)`),
 * which quietly overshot the byte budget it was derived from: 202 requested
 * slots became 31×7×1 = 217, i.e. 137 MiB against a 128 MiB cap — 7.4% over,
 * per pool, unaudited. Since `desiredSlots` is already `floor(budget /
 * slotBytes)`, the invariant "product ≤ desiredSlots" is exactly the invariant
 * "capacity × slotBytes ≤ budget".
 *
 * `minSlots` is the P16 coarsest-grid floor, which DELIBERATELY overrides the
 * byte budget — a pool that cannot hold its own coarsest level has no fallback
 * chain and renders nothing. When no in-budget factorization reaches it, the
 * floor wins and the overshoot is intentional.
 */
export function chooseSlotGrid(
  desiredSlots: number,
  maxSlots: Vec3,
  minSlots = 1,
): { slotGrid: Vec3; capacity: number } {
  const wanted = Math.max(1, Math.floor(desiredSlots));
  let best: Vec3 = [1, 1, 1];
  let bestCapacity = 1;

  // Search x downward: wide-and-flat grids keep z (the axis the channel slabs
  // multiply) small, which is the axis most likely to hit the extent cap.
  for (let gx = Math.min(maxSlots[0], wanted); gx >= 1; gx--) {
    const gy = Math.min(maxSlots[1], Math.floor(wanted / gx));
    if (gy < 1) continue;
    const gz = Math.min(maxSlots[2], Math.floor(wanted / (gx * gy)));
    if (gz < 1) continue;
    const capacity = gx * gy * gz;
    if (capacity > wanted) continue; // never overshoot the budget
    if (capacity > bestCapacity) {
      bestCapacity = capacity;
      best = [gx, gy, gz];
      if (capacity === wanted) break; // exact factorization; cannot do better
    }
  }

  if (bestCapacity >= minSlots) return { slotGrid: best, capacity: bestCapacity };

  // The coarsest-level floor could not be met inside the budget. Fall back to
  // the round-up grid and accept the overshoot — see the P16 note above.
  const gx = Math.min(maxSlots[0], Math.max(1, minSlots));
  const gy = Math.min(maxSlots[1], Math.ceil(minSlots / gx));
  const gz = Math.min(maxSlots[2], Math.ceil(minSlots / (gx * gy)));
  return { slotGrid: [gx, gy, gz], capacity: gx * gy * gz };
}

/**
 * A slot grid that can GROW to `ceilingSlots` by adding z-layers alone.
 *
 * Growing in z keeps every resident slot where it is: a slot index maps to
 * `(i % gx, ⌊i/gx⌋ % gy, ⌊i/(gx·gy)⌋)`, which does not move while gx and gy
 * stay, so a grown atlas is the old texture copied to its origin plus free
 * slots, and no page entry is rewritten. So gx·gy is chosen for the CEILING,
 * and only gz for the request.
 *
 * Today's factorization is kept whenever its own z room already reaches the
 * ceiling (most small pyramids: their ceiling is a few slots), so those pools
 * are allocated exactly as before. Otherwise the start may sit up to one
 * z-layer below `desiredSlots`; it grows back on the first replan.
 */
export function chooseGrowableSlotGrid(
  desiredSlots: number,
  maxSlots: Vec3,
  minSlots: number,
  ceilingSlots: number,
): { slotGrid: Vec3; capacity: number } {
  const exact = chooseSlotGrid(desiredSlots, maxSlots, minSlots);
  const reach = (grid: Vec3) => grid[0] * grid[1] * maxSlots[2];
  if (ceilingSlots <= exact.capacity || reach(exact.slotGrid) >= ceilingSlots) return exact;

  // The smallest gx·gy whose full z room covers the ceiling, wide first.
  const wantedLayer = Math.ceil(ceilingSlots / maxSlots[2]);
  let best: [number, number] | null = null;
  for (let gx = Math.min(maxSlots[0], wantedLayer); gx >= 1; gx--) {
    const gy = Math.ceil(wantedLayer / gx);
    if (gy > maxSlots[1]) break;
    if (best === null || gx * gy < best[0] * best[1]) best = [gx, gy];
    if (gx * gy === wantedLayer) break;
  }
  // No layer covers it (the ceiling is past the extent itself): the largest
  // layer the extent allows still grows the furthest.
  const [gx, gy] = best ?? [maxSlots[0], maxSlots[1]];
  const layer = gx * gy;
  let gz = Math.min(maxSlots[2], Math.floor(Math.max(1, desiredSlots) / layer));
  // A layer bigger than the request would overshoot the budget from the
  // start: then today's grid is the better deal, growing only within its room.
  if (gz < 1) return exact;
  // The P16 coarsest-level floor overrides the budget, as in chooseSlotGrid.
  if (layer * gz < minSlots) gz = Math.min(maxSlots[2], Math.ceil(minSlots / layer));
  return { slotGrid: [gx, gy, gz], capacity: layer * gz };
}

/**
 * Slots per axis a page entry can address: its slot coordinates are one byte
 * each (`encodePageEntry`), so coordinate 256 would wrap to 0 and the brick
 * would be read out of somebody else's slot.
 */
export const MAX_SLOTS_PER_AXIS = 256;

/**
 * The largest slot grid an atlas may have: as many slots as the texture
 * extent fits, and never more than a page entry can address. The extent alone
 * lets a 2D one-channel atlas (256×256×1 slots) put 2048 slots in z, which only
 * the byte budget kept out of reach until a user-set budget lifted it.
 */
export function maxSlotGrid(slotSize: Vec3, maxExtent: number): Vec3 {
  const axis = (size: number) =>
    Math.max(1, Math.min(MAX_SLOTS_PER_AXIS, Math.floor(maxExtent / size)));
  return [axis(slotSize[0]), axis(slotSize[1]), axis(slotSize[2])];
}

export function createBrickAtlas(opts: {
  spec: BrickSpec;
  dtype: string;
  desiredSlots: number;
  /** P16 coarsest-grid floor; overrides the byte budget when they conflict. */
  minSlots?: number;
  /**
   * The most slots this atlas may ever grow to (`growBrickAtlas`): the grid's
   * x/y are sized so z-layers alone can reach it. Omitted = never grows past
   * the room the request's own grid leaves.
   */
  ceilingSlots?: number;
  maxExtent: number;
  filter: "linear" | "nearest";
  /**
   * Native-WebGPU-backend only: let the GPU repack kernel `textureStore`
   * into the atlas. Applied only for r32f — `r8unorm` is not a core
   * storage-texture format, so an r8 atlas with this usage would fail
   * `createTexture` validation (the r8 repack kernel instead packs into a
   * storage buffer that is `copyBufferToTexture`d into the atlas).
   */
  computeStorage?: boolean;
  /**
   * Override the dtype-derived kind. Used by phasor layers: their slabs hold a
   * DERIVED (g, s) — signed, in [-1, 1] — which an r8unorm atlas can neither
   * represent nor quantize acceptably (a 1/255 step in g is a visible step in
   * lifetime), so they force r32f even over uint8 source data.
   */
  kind?: AtlasKind;
}): BrickAtlas {
  const { spec, dtype, desiredSlots, maxExtent, filter } = opts;
  const kind = opts.kind ?? atlasKindForDtype(dtype);
  const slotSize: Vec3 = [spec.stored[0], spec.stored[1], atlasSlotDepth(spec, kind)];

  const maxSlots = maxSlotGrid(slotSize, maxExtent);
  const { slotGrid, capacity } = chooseGrowableSlotGrid(
    desiredSlots,
    maxSlots,
    opts.minSlots ?? 1,
    opts.ceilingSlots ?? 0,
  );
  const size = gridTexels(slotGrid, slotSize);
  const textureOptions: AtlasTextureOptions = {
    kind,
    filter,
    computeStorage: opts.computeStorage === true,
  };

  return {
    texture: makeAtlasTexture(size, textureOptions),
    kind,
    channelsPerTexel: atlasChannelsPerTexel(kind),
    slotSize,
    slotGrid,
    capacity,
    size,
    dataScale: kind === "r8" || kind === "rgba8" ? 255 : kind === "r16f" ? 65535 : 1,
    byteLength: size[0] * size[1] * size[2] * atlasBytesPerVoxel(kind),
    maxSlots,
    textureOptions,
  };
}

const gridTexels = (slotGrid: Vec3, slotSize: Vec3): Vec3 => [
  slotGrid[0] * slotSize[0],
  slotGrid[1] * slotSize[1],
  slotGrid[2] * slotSize[2],
];

/**
 * The atlas texture itself. The ONE factory for it: a grown atlas must be made
 * exactly like the first, or it silently loses what these flags carry.
 */
function makeAtlasTexture(size: Vec3, options: AtlasTextureOptions): THREE.Data3DTexture {
  const { kind, filter } = options;
  // No CPU backing: WebGPU textures are zero-initialized by spec, so a
  // null-data Data3DTexture starts black and every byte arrives via
  // writeTexture (this also skips the one-time full zero upload a mirror
  // paid).
  const texture = new THREE.Data3DTexture(null, size[0], size[1], size[2]);
  // No explicit internalFormat: the backend derives it from format+type
  // (r8unorm/r16float/r32float). Setting a WebGL enum string here would be
  // passed verbatim to GPUDevice.createTexture, which throws and silently
  // degrades the texture to a 1x1 2D placeholder.
  texture.format = kind === "rgba8" ? THREE.RGBAFormat : THREE.RedFormat;
  texture.type =
    kind === "r8" || kind === "rgba8"
      ? THREE.UnsignedByteType
      : kind === "r16f"
        ? THREE.HalfFloatType
        : THREE.FloatType;
  texture.minFilter = filter === "linear" ? THREE.LinearFilter : THREE.NearestFilter;
  texture.magFilter = filter === "linear" ? THREE.LinearFilter : THREE.NearestFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.wrapR = THREE.ClampToEdgeWrapping;
  texture.unpackAlignment = 1;
  texture.flipY = false;
  // A copy into a grown atlas would otherwise rebuild mips it does not have.
  texture.generateMipmaps = false;
  texture.needsUpdate = true; // create the GPU texture
  // The load-bearing line of a mirror-less atlas: three's Textures.updateTexture
  // runs `backend.createTexture` (pure GPU allocation — WebGPU zero-
  // initializes it) unconditionally, but gates the DATA upload on
  // `source.dataReady` (a documented Source field for exactly this). With a
  // null image.data the upload path would throw inside `writeTexture`
  // ("Overload resolution failed" — no null guard in `_copyBufferToTexture`),
  // which is precisely how `initTexture` on a mirror-less pool crashed pool
  // creation. dataReady stays false for the texture's whole life: every
  // byte arrives through `uploadTexSubImage3D`'s direct queue writes.
  texture.source.dataReady = false;

  if (options.computeStorage && kind === "r32f") {
    // In three r184 this flag's ONLY effect on a sampled Data3DTexture is
    // adding GPUTextureUsage.STORAGE_BINDING at createTexture
    // (WebGPUTextureUtils.js) — sampling bindings key off isData3DTexture and
    // node code off isStorageTextureNode, both unaffected. Verified against
    // r184 source; the gpu-repack parity self-test guards three upgrades.
    (texture as THREE.Data3DTexture & { isStorageTexture?: boolean }).isStorageTexture = true;
  }
  return texture;
}

// ---------------------------------------------------------------------------
// Growth
// ---------------------------------------------------------------------------

/** What an atlas becomes when it grows: z-layers added, x/y unchanged. */
export type AtlasGrowthPlan = {
  slotGrid: Vec3;
  capacity: number;
  size: Vec3;
  byteLength: number;
};

/**
 * The grid an atlas reaches on the way to `targetSlots`, or null when it
 * cannot add even one z-layer (the target is within a layer of what it has,
 * or its z room is spent). Never past `targetSlots`: the target is a byte
 * budget's worth of slots.
 */
export function planAtlasGrowth(atlas: BrickAtlas, targetSlots: number): AtlasGrowthPlan | null {
  const [gx, gy, gz] = atlas.slotGrid;
  const layer = gx * gy;
  const nextGz = Math.min(atlas.maxSlots[2], Math.floor(targetSlots / layer));
  if (nextGz <= gz) return null;
  const slotGrid: Vec3 = [gx, gy, nextGz];
  const size = gridTexels(slotGrid, atlas.slotSize);
  return {
    slotGrid,
    capacity: layer * nextGz,
    size,
    byteLength: size[0] * size[1] * size[2] * atlasBytesPerVoxel(atlas.kind),
  };
}

/** A grown texture allocated but not yet in use. */
export type AtlasGrowth = {
  atlas: BrickAtlas;
  plan: AtlasGrowthPlan;
  texture: THREE.Data3DTexture;
  /** Resolves true once the allocation is known to have succeeded. */
  ready: Promise<boolean>;
};

/**
 * Phase one of a grow: allocate the bigger texture beside the old one, under
 * WebGPU error scopes. WebGPU reports an allocation that ran out of memory
 * only asynchronously, so nothing switches yet: the old atlas keeps serving
 * and keeps taking uploads until `commitAtlasGrowth`.
 */
export function beginAtlasGrowth(
  renderer: SceneRenderer,
  atlas: BrickAtlas,
  plan: AtlasGrowthPlan,
): AtlasGrowth {
  const texture = makeAtlasTexture(plan.size, atlas.textureOptions);
  const ready = withGpuErrorScopes(renderer, () => {
    (renderer as unknown as { initTexture?: (t: THREE.Texture) => void }).initTexture?.(texture);
  });
  return { atlas, plan, texture, ready };
}

/**
 * Phase two, synchronous from start to end so no upload can land between the
 * copy and the swap: copy the old texture into the new one's origin (slot
 * coordinates do not move, see `chooseGrowableSlotGrid`), switch the atlas
 * over, point every material at it, and release the old texture. Uploads
 * queued before this run before the copy (one queue, in order) and are
 * carried over; everything after it reads `atlas.texture` and finds the new
 * one.
 */
export function commitAtlasGrowth(renderer: SceneRenderer, growth: AtlasGrowth): void {
  const { atlas, plan, texture } = growth;
  const old = atlas.texture;
  const [w, h, d] = atlas.size;
  // A FULL Box3: without a region the backend copies width × height × ONE
  // slice (WebGPUBackend.copyTextureToTexture defaults depth to 1).
  renderer.copyTextureToTexture(
    old,
    texture,
    new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(w, h, d)),
    new THREE.Vector3(0, 0, 0),
  );
  atlas.texture = texture;
  atlas.slotGrid = plan.slotGrid;
  atlas.capacity = plan.capacity;
  atlas.size = plan.size;
  atlas.byteLength = plan.byteLength;
  syncAtlasNodes(atlas);
  // WebGPU keeps the memory until the submitted copy has read it.
  old.dispose();
}

/** A grow that will not happen: release the texture it allocated. */
export function abandonAtlasGrowth(growth: AtlasGrowth): void {
  growth.texture.dispose();
}

/**
 * Upload one repacked brick into a slot. False when nothing reached the slot
 * (no backend texture yet/any more) — the caller must not map it RESIDENT.
 */
export function writeBrickToAtlas(
  renderer: SceneRenderer,
  atlas: BrickAtlas,
  slotCoords: Vec3,
  brick: BrickArray,
): boolean {
  return uploadTexSubImage3D(
    renderer,
    atlas.texture,
    atlas.kind,
    [
      slotCoords[0] * atlas.slotSize[0],
      slotCoords[1] * atlas.slotSize[1],
      slotCoords[2] * atlas.slotSize[2],
    ],
    [atlas.slotSize[0], atlas.slotSize[1], atlas.slotSize[2]],
    brick,
  );
}

export function disposeBrickAtlas(atlas: BrickAtlas): void {
  atlas.texture.dispose();
}
