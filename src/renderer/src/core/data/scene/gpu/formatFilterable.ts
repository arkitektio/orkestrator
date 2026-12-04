/**
 * Whether a device can FILTER a texture format — bind it where a shader
 * declares `sampleType: "float"` (a linear sampler).
 *
 * A feature only says the format EXISTS. `texture-formats-tier1` makes
 * `r16unorm` a format, but Chromium's Dawn reports it as unfilterable-float
 * on some builds: every bind group over a linearly sampled atlas of it is
 * then refused ("None of the supported sample types (UnfilterableFloat) …
 * match the expected sample types (Float)") and the layer draws nothing.
 * WebGPU has no query for this, so it is asked the only way there is: make
 * the bind group under an error scope and see whether validation objects.
 *
 * No @webgpu/types in this project: the device is typed structurally.
 */
export type FilterProbeDevice = {
  pushErrorScope(filter: "validation"): void;
  popErrorScope(): Promise<unknown | null>;
  createTexture(descriptor: Record<string, unknown>): { createView(): unknown; destroy(): void };
  createBindGroupLayout(descriptor: Record<string, unknown>): unknown;
  createBindGroup(descriptor: Record<string, unknown>): unknown;
};

/** GPUTextureUsage.TEXTURE_BINDING */
const TEXTURE_BINDING = 0x04;
/** GPUShaderStage.FRAGMENT */
const FRAGMENT = 0x2;

/** False on any doubt: an error, a throw, a device that cannot be asked. */
export async function deviceFiltersFormat(device: FilterProbeDevice, format: string): Promise<boolean> {
  try {
    device.pushErrorScope("validation");
    let scopeOpen = true;
    try {
      const texture = device.createTexture({
        size: [4, 4, 4],
        dimension: "3d",
        format,
        usage: TEXTURE_BINDING,
      });
      const layout = device.createBindGroupLayout({
        entries: [{ binding: 0, visibility: FRAGMENT, texture: { sampleType: "float", viewDimension: "3d" } }],
      });
      device.createBindGroup({ layout, entries: [{ binding: 0, resource: texture.createView() }] });
      scopeOpen = false;
      const error = await device.popErrorScope();
      texture.destroy();
      return error === null || error === undefined;
    } finally {
      // A throw between push and pop must not leave the scope on the stack.
      if (scopeOpen) await device.popErrorScope().catch(() => null);
    }
  } catch {
    return false;
  }
}
