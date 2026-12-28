import * as THREE from "three";
import { uniform } from "three/tsl";

import type { Vec3 } from "../../../platform/coords/levelGeometry";
import {
  getBackendTexture,
  getWebGPUDevice,
  type SceneRenderer,
} from "../../../platform/gpu/sceneRenderer";
import {
  BufferUsage,
  SHADER_STAGE_COMPUTE,
  type ComputeDevice,
  type GpuBindGroup,
  type GpuBindGroupLayout,
  type GpuBuffer,
  type GpuComputePipeline,
  type GpuTextureView,
} from "../../../platform/gpu/webgpuTypes";
import type { BrickSpec } from "../octree/brickSpec";
import type { BrickAtlas } from "./brickAtlas";

/**
 * EMPTY-SPACE CELLS INSIDE A BRICK, for the label raymarcher.
 *
 * A brick of pure background is EMPTY in the page table and hopped whole. A
 * brick holding ONE object is resident, and the ray used to step through all
 * 64³ of it at sub-voxel pitch — which, for a mask of separate cells, is where
 * nearly every step went. This is one small texel per 8³ cell of each atlas
 * slot saying "nothing but id 0 in here", so the ray hops the cell instead.
 *
 * Marked on the GPU, from the atlas itself, after BOTH upload paths (the CPU
 * write and the compute repack): one kernel, one definition of "empty", and no
 * readback — the flag is in place for the same frame that first draws the slot.
 *
 * THE SAFE VALUE IS ZERO. 1 means PROVEN empty, 0 means unknown: a fresh
 * texture, a kernel still compiling and a device without compute all read as
 * "step through it", never as "nothing here". What must never happen is a slot
 * whose contents were replaced keeping the old flags, so every written slot is
 * queued (`noteSlotWritten`) and re-marked before the next frame renders.
 */

/** Edge of one cell, in voxels of the brick's level. */
export const BRICK_CELL_SIZE = 8;

export type BrickCells = {
  /** One rgba8 texel per cell, slot grids side by side; `.r` = 1 → empty. */
  texture: THREE.Data3DTexture;
  /** Cells per slot. */
  grid: Vec3;
  payload: Vec3;
  border: number;
  /** Slots written since they were last marked, by slot index. */
  dirty: Map<number, Vec3>;
  /** 0 once marking failed: the flags can go stale, so nobody may read them.
   * A TSL uniform shared by every material over the pool. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  uUsable: any;
};

export const cellGridOf = (payload: Vec3): Vec3 => [
  Math.ceil(payload[0] / BRICK_CELL_SIZE),
  Math.ceil(payload[1] / BRICK_CELL_SIZE),
  Math.ceil(payload[2] / BRICK_CELL_SIZE),
];

export function createBrickCells(atlas: BrickAtlas, spec: BrickSpec): BrickCells {
  const payload: Vec3 = [spec.payload[0], spec.payload[1], spec.payload[2]];
  const grid = cellGridOf(payload);
  const texture = new THREE.Data3DTexture(
    null,
    atlas.slotGrid[0] * grid[0],
    atlas.slotGrid[1] * grid[1],
    atlas.slotGrid[2] * grid[2],
  );
  texture.format = THREE.RGBAFormat;
  texture.type = THREE.UnsignedByteType;
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.unpackAlignment = 1;
  texture.flipY = false;
  texture.needsUpdate = true;
  // No CPU data ever, and written by a compute pass: the same two switches as
  // the atlas (`createBrickAtlas` says what each does in three).
  texture.source.dataReady = false;
  (texture as THREE.Data3DTexture & { isStorageTexture?: boolean }).isStorageTexture = true;
  return {
    texture,
    grid,
    payload,
    border: spec.border,
    dirty: new Map(),
    uUsable: uniform(1, "float"),
  };
}

export const disposeBrickCells = (cells: BrickCells | null | undefined): void => {
  cells?.dirty.clear();
  cells?.texture.dispose();
};

/** A slot's contents were (or are about to be, this drain) replaced. */
export const noteSlotWritten = (
  cells: BrickCells | null | undefined,
  slot: { index: number; coords: Vec3 },
): void => {
  cells?.dirty.set(slot.index, slot.coords);
};

const WORKGROUP = 4;
/** vec4<u32> words before the slot list. */
const HEADER_WORDS = 3;

/** The job buffer of one pool: geometry header, then one vec4 per slot. */
export function packCellJobs(
  atlas: Pick<BrickAtlas, "slotSize">,
  cells: Pick<BrickCells, "grid" | "payload" | "border">,
  slots: readonly Vec3[],
): { words: Uint32Array; workgroups: Vec3 } {
  const groupsZ = Math.ceil(cells.grid[2] / WORKGROUP);
  const words = new Uint32Array((HEADER_WORDS + slots.length) * 4);
  words.set([...atlas.slotSize, cells.border], 0);
  words.set([...cells.grid, groupsZ * WORKGROUP], 4);
  words.set([...cells.payload, 0], 8);
  slots.forEach((slot, i) => words.set([...slot, 0], (HEADER_WORDS + i) * 4));
  return {
    words,
    workgroups: [
      Math.ceil(cells.grid[0] / WORKGROUP),
      Math.ceil(cells.grid[1] / WORKGROUP),
      groupsZ * slots.length,
    ],
  };
}

export const BRICK_CELLS_WGSL = /* wgsl */ `
@group(0) @binding(0) var<storage, read> jobs: array<vec4<u32>>;
@group(0) @binding(1) var atlas: texture_3d<f32>;
@group(0) @binding(2) var cells: texture_storage_3d<rgba8unorm, write>;

@compute @workgroup_size(${WORKGROUP}, ${WORKGROUP}, ${WORKGROUP})
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let slot_size = jobs[0].xyz;
  let border = jobs[0].w;
  let grid = jobs[1].xyz;
  let span = jobs[1].w;
  let payload = jobs[2].xyz;
  let cell = vec3<u32>(gid.x, gid.y, gid.z % span);
  if (any(cell >= grid)) { return; }
  let slot = jobs[${HEADER_WORDS}u + gid.z / span].xyz;
  let origin = slot * slot_size + vec3<u32>(border);
  let lo = cell * ${BRICK_CELL_SIZE}u;
  let hi = min(lo + vec3<u32>(${BRICK_CELL_SIZE}u), payload);
  var occupied = false;
  for (var z = lo.z; z < hi.z && !occupied; z = z + 1u) {
    for (var y = lo.y; y < hi.y && !occupied; y = y + 1u) {
      for (var x = lo.x; x < hi.x; x = x + 1u) {
        if (textureLoad(atlas, origin + vec3<u32>(x, y, z), 0).r != 0.0) {
          occupied = true;
          break;
        }
      }
    }
  }
  textureStore(cells, slot * grid + cell, vec4<f32>(select(1.0, 0.0, occupied), 0.0, 0.0, 1.0));
}
`;

type Target = { atlas: BrickAtlas; cells: BrickCells };
type Binding = { source: unknown; destination: unknown; gen: number; group: GpuBindGroup };
type ViewSource = { createView(descriptor: object): GpuTextureView };

/** Runs the marking kernel over written slots. One per renderer. */
export class BrickCellMarker {
  private pipeline: GpuComputePipeline | null = null;
  private broken = false;
  private probed = false;
  private readonly layout: GpuBindGroupLayout;
  private jobs: GpuBuffer | null = null;
  private jobsBytes = 0;
  private jobsGen = 0;
  private readonly bindings = new WeakMap<BrickCells, Binding>();

  constructor(
    private readonly renderer: SceneRenderer,
    private readonly device: ComputeDevice,
    /** The kernel compiled: slots noted meanwhile can be marked now. */
    onReady: () => void,
  ) {
    this.layout = device.createBindGroupLayout({
      label: "brick-cells",
      entries: [
        { binding: 0, visibility: SHADER_STAGE_COMPUTE, buffer: { type: "read-only-storage" } },
        {
          binding: 1,
          visibility: SHADER_STAGE_COMPUTE,
          // Loaded, never filtered: r32f, r16unorm and r8unorm alike.
          texture: { sampleType: "unfilterable-float", viewDimension: "3d" },
        },
        {
          binding: 2,
          visibility: SHADER_STAGE_COMPUTE,
          storageTexture: { access: "write-only", format: "rgba8unorm", viewDimension: "3d" },
        },
      ],
    });
    device
      .createComputePipelineAsync({
        label: "brick-cells",
        layout: device.createPipelineLayout({ bindGroupLayouts: [this.layout] }),
        compute: {
          module: device.createShaderModule({ label: "brick-cells", code: BRICK_CELLS_WGSL }),
          entryPoint: "main",
        },
      })
      .then((pipeline) => {
        this.pipeline = pipeline;
        onReady();
      })
      .catch((error) => {
        this.broken = true;
        console.warn("[bricks] cell marking kernel failed to build; masks step every voxel", error);
      });
  }

  /**
   * Mark the slots written since the last call. AFTER the repack's submit and
   * before the frame renders. Slots stay queued while the kernel compiles.
   */
  run(targets: Iterable<Target>): void {
    if (this.broken) {
      // Unmarked now, so stale for good: stop every material reading them.
      for (const { cells } of targets) cells.uUsable.value = 0;
      return;
    }
    if (!this.pipeline) return;
    for (const target of targets) {
      if (target.cells.dirty.size === 0) continue;
      try {
        this.mark(target);
      } catch (error) {
        this.broken = true;
        console.warn("[bricks] cell marking failed; masks step every voxel", error);
      }
      if (this.broken) break;
    }
    if (this.broken) for (const { cells } of targets) cells.uUsable.value = 0;
  }

  private mark({ atlas, cells }: Target): void {
    const source = getBackendTexture(this.renderer, atlas.texture);
    const destination = getBackendTexture(this.renderer, cells.texture);
    if (!source || !destination) return; // still queued
    const { words, workgroups } = packCellJobs(atlas, cells, [...cells.dirty.values()]);
    if (!this.jobs || this.jobsBytes < words.byteLength) {
      this.jobs?.destroy();
      this.jobsBytes = Math.max(words.byteLength, 4096);
      this.jobs = this.device.createBuffer({
        label: "brick-cells jobs",
        size: this.jobsBytes,
        usage: BufferUsage.STORAGE | BufferUsage.COPY_DST,
      });
      this.jobsGen += 1;
    }
    // One buffer for every pool: writes and submits are ordered on the queue.
    this.device.queue.writeBuffer(this.jobs, 0, words);

    let binding = this.bindings.get(cells);
    if (
      !binding ||
      binding.source !== source ||
      binding.destination !== destination ||
      binding.gen !== this.jobsGen
    ) {
      const view = (texture: unknown) =>
        (texture as ViewSource).createView({ dimension: "3d", baseMipLevel: 0, mipLevelCount: 1 });
      binding = {
        source,
        destination,
        gen: this.jobsGen,
        group: this.device.createBindGroup({
          label: "brick-cells",
          layout: this.layout,
          entries: [
            { binding: 0, resource: { buffer: this.jobs } },
            { binding: 1, resource: view(source) },
            { binding: 2, resource: view(destination) },
          ],
        }),
      };
      this.bindings.set(cells, binding);
    }

    // A validation error does not throw. Ask once, so a device that refuses
    // the pass is told apart from one that runs it.
    const probe = !this.probed && this.device.pushErrorScope && this.device.popErrorScope;
    if (probe) this.device.pushErrorScope!("validation");
    const encoder = this.device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(this.pipeline!);
    pass.setBindGroup(0, binding.group);
    pass.dispatchWorkgroups(workgroups[0], workgroups[1], workgroups[2]);
    pass.end();
    this.device.queue.submit([encoder.finish()]);
    if (probe) {
      this.probed = true;
      void this.device.popErrorScope!().then((error) => {
        if (!error) return;
        this.broken = true;
        cells.uUsable.value = 0;
        console.warn("[bricks] cell marking refused; masks step every voxel:", error.message);
      });
    }
    cells.dirty.clear();
  }

  dispose(): void {
    this.broken = true;
    this.jobs?.destroy();
    this.jobs = null;
  }
}

/** Null when there is no device to compute on. */
export function createBrickCellMarker(
  renderer: SceneRenderer,
  onReady: () => void,
): BrickCellMarker | null {
  const device = getWebGPUDevice(renderer);
  if (!device) return null;
  try {
    return new BrickCellMarker(renderer, device as unknown as ComputeDevice, onReady);
  } catch (error) {
    console.warn("[bricks] cell marking unavailable; masks step every voxel", error);
    return null;
  }
}
