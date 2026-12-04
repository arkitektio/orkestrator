import type * as THREE from "three";
import {
  getBackend,
  getWebGPUDevice,
  type SceneRenderer,
} from "../../../platform/gpu/sceneRenderer";

/**
 * Partial 3D-texture upload via `device.queue.writeTexture` on the backend's
 * GPUTexture (P19 / WebGPU migration) — the native path, with no row-alignment
 * constraints and no global unpack state. The ANGLE `texSubImage3D` path this
 * replaced cost ~17.5 ms/brick on an M2.
 *
 * When the texture is not yet initialized (first frames, or a fresh device
 * after a remount) it is realized on the spot with `renderer.initTexture`,
 * then written. Only if that fails does it fall back to a full
 * `needsUpdate` re-spec — correct ONLY for textures with a CPU source
 * (page tables). Atlases have none (lazy mirror, R3), so for them the
 * fallback would upload nothing while reporting success: return false.
 *
 * All brick and page-level buffers are contiguous exactly at their upload
 * extents (tightly packed rows/images).
 */

export type TexelKind = "r8" | "rg8" | "r16" | "r16f" | "r32f" | "rgba8";

const BYTES_PER_TEXEL: Record<TexelKind, number> = {
  r8: 1,
  rg8: 2,
  r16: 2,
  r16f: 2,
  r32f: 4,
  rgba8: 4,
};

export function uploadTexSubImage3D(
  renderer: SceneRenderer,
  texture: THREE.Data3DTexture,
  kind: TexelKind,
  dest: readonly [number, number, number],
  size: readonly [number, number, number],
  data: ArrayBufferView,
  /**
   * Source layout when `data` is NOT tightly packed at `size` — lets a caller
   * upload a sub-box straight out of a larger mirror without a staging copy
   * (`writeTexture` reads strided source data natively; no alignment
   * constraints apply on this path, unlike buffer→texture copies).
   */
  layout?: { offsetBytes: number; bytesPerRow: number; rowsPerImage: number },
): boolean {
  const backend = getBackend(renderer);
  if (!backend) return false;

  const device = getWebGPUDevice(renderer);
  if (!device) return false;

  const lookup = () =>
    (backend.get(texture) as { texture?: unknown } | undefined)?.texture;
  let gpuTexture = lookup();
  if (!gpuTexture) {
    (renderer as unknown as { initTexture?: (texture: unknown) => void }).initTexture?.(texture);
    gpuTexture = lookup();
  }
  if (!gpuTexture) {
    const image = texture.image as { data?: ArrayBufferView | null } | undefined;
    if (!image?.data) return false;
    // A CPU source mirrors every write: a full re-spec is correct, just not
    // incremental.
    texture.needsUpdate = true;
    return true;
  }

  device.queue.writeTexture(
    { texture: gpuTexture, origin: [dest[0], dest[1], dest[2]] },
    data,
    {
      offset: layout?.offsetBytes ?? 0,
      bytesPerRow: layout?.bytesPerRow ?? size[0] * BYTES_PER_TEXEL[kind],
      rowsPerImage: layout?.rowsPerImage ?? size[1],
    },
    [size[0], size[1], size[2]],
  );
  return true;
}
