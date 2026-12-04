/**
 * WebGPU is a hard requirement for the scene.
 *
 * three 0.184's `WebGPURenderer` silently swaps in a WebGL2 backend when the
 * adapter cannot be acquired (`three.webgpu.js:58528`), and offers no
 * `forceWebGPU` option — its constructor clobbers any caller-supplied
 * `getFallback` (`three.webgpu.js:82651`). Worse, R3F v9 fire-and-forgets the
 * async `gl` factory (`react-three-fiber.esm.js:111`), so a throw from inside
 * it cannot drive any UI.
 *
 * Support is therefore gated HERE, before `<Canvas>` ever mounts — the one
 * place where a failure can still be rendered to the user.
 */

import { deviceFiltersFormat, type FilterProbeDevice } from "./formatFilterable";

export class WebGPUUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WebGPUUnavailableError";
  }
}

type NavigatorGPU = { gpu?: { requestAdapter: () => Promise<unknown | null> } };

let probe: Promise<void> | null = null;

/** Features of the adapter the probe found; empty until it resolves. */
let adapterFeatures: ReadonlySet<string> = new Set();

/**
 * Whether the probed adapter offers a WebGPU feature (`texture-formats-tier1`,
 * …). Synchronous on purpose: callers ask after `assertWebGPUSupported()`
 * resolved, and before it has, the answer is `false` — the conservative one.
 *
 * A HINT, not a guarantee: the probe asks for the default adapter, a renderer
 * may ask with a `powerPreference` and get another one. Code that depends on
 * the answer must check the device it is finally given.
 */
export function adapterHasFeature(name: string): boolean {
  return adapterFeatures.has(name);
}

let filterableR16Unorm = false;

/**
 * Whether `r16unorm` can be sampled with a linear filter here — which is more
 * than having the format (`formatFilterable.ts`). The same kind of HINT as
 * `adapterHasFeature`, and `false` until the probe resolved.
 */
export function adapterFiltersR16Unorm(): boolean {
  return filterableR16Unorm;
}

async function probeWebGPU(): Promise<void> {
  const gpu = (navigator as unknown as NavigatorGPU).gpu;
  if (!gpu) {
    throw new WebGPUUnavailableError(
      "WebGPU is required but unavailable: navigator.gpu is missing. The " +
        "Chromium WebGPU switches are set in the main process — picking them " +
        "up needs a full app restart, not a window reload.",
    );
  }

  let adapter: unknown | null;
  try {
    adapter = await gpu.requestAdapter();
  } catch (error) {
    throw new WebGPUUnavailableError(
      "WebGPU is required but the adapter request failed: " +
        (error instanceof Error ? error.message : String(error)),
    );
  }

  if (!adapter) {
    throw new WebGPUUnavailableError(
      "WebGPU is required but no GPU adapter is available: navigator.gpu " +
        "exists, but requestAdapter() returned null — the GPU or driver " +
        "rejected WebGPU (a blocklisted driver, or a headless/software session).",
    );
  }

  const features = (adapter as { features?: Iterable<string> }).features;
  try {
    adapterFeatures = new Set(features ?? []);
  } catch {
    adapterFeatures = new Set();
  }
  filterableR16Unorm = adapterFeatures.has(R16_UNORM_FORMAT_FEATURE)
    ? await probeFiltersR16Unorm(adapter)
    : false;
}

/** The feature that makes `r16unorm` a texture format at all. */
const R16_UNORM_FORMAT_FEATURE = "texture-formats-tier1";

/**
 * Asked on a throwaway device of the probed adapter (the renderer's own does
 * not exist yet, and pools are sized before it does). Its own adapter: one
 * adapter makes one device.
 */
async function probeFiltersR16Unorm(adapter: unknown): Promise<boolean> {
  try {
    const device = await (
      adapter as { requestDevice(d: { requiredFeatures: string[] }): Promise<FilterProbeDevice & { destroy(): void }> }
    ).requestDevice({ requiredFeatures: [R16_UNORM_FORMAT_FEATURE] });
    try {
      return await deviceFiltersFormat(device, "r16unorm");
    } finally {
      device.destroy();
    }
  } catch {
    return false;
  }
}

/**
 * Resolves iff WebGPU can be used; rejects with `WebGPUUnavailableError`.
 *
 * Memoized on the module: scene remounts and 2D/3D switches must not re-probe.
 * Rejections memoize too — an adapter that was absent at startup does not
 * appear mid-session.
 */
export function assertWebGPUSupported(): Promise<void> {
  probe ??= probeWebGPU();
  return probe;
}

/** Test seam: drops the memoized probe so a suite can vary `navigator.gpu`. */
export function resetWebGPUSupportProbeForTests(): void {
  probe = null;
  adapterFeatures = new Set();
  filterableR16Unorm = false;
}
