import { describe, expect, it, vi } from "vitest";
import { deviceFiltersFormat, type FilterProbeDevice } from "./formatFilterable";

const device = (error: unknown, overrides: Partial<FilterProbeDevice> = {}) => {
  const destroy = vi.fn();
  const fake: FilterProbeDevice = {
    pushErrorScope: vi.fn(),
    popErrorScope: vi.fn(async () => error),
    createTexture: vi.fn(() => ({ createView: () => ({}), destroy })),
    createBindGroupLayout: vi.fn(() => ({})),
    createBindGroup: vi.fn(() => ({})),
    ...overrides,
  };
  return { fake, destroy };
};

describe("deviceFiltersFormat", () => {
  it("is true when the bind group validates, and asks for a filterable 3D binding of that format", async () => {
    const { fake, destroy } = device(null);
    expect(await deviceFiltersFormat(fake, "r16unorm")).toBe(true);
    expect(fake.createTexture).toHaveBeenCalledWith(expect.objectContaining({ format: "r16unorm", dimension: "3d" }));
    expect(fake.createBindGroupLayout).toHaveBeenCalledWith({
      entries: [expect.objectContaining({ texture: { sampleType: "float", viewDimension: "3d" } })],
    });
    expect(destroy).toHaveBeenCalled();
  });

  it("is false when validation objects (the format is unfilterable here)", async () => {
    expect(await deviceFiltersFormat(device({ message: "UnfilterableFloat" }).fake, "r16unorm")).toBe(false);
  });

  it("is false, with the scope popped, when the device throws", async () => {
    const { fake } = device(null, {
      createTexture: () => {
        throw new TypeError("unknown format");
      },
    });
    expect(await deviceFiltersFormat(fake, "r16unorm")).toBe(false);
    expect(fake.popErrorScope).toHaveBeenCalledTimes(1);
  });
});
