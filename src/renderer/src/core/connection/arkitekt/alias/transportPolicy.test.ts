// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  localStorage.clear();
  vi.resetModules();
});

describe("transport policy", () => {
  it("is read from the stored settings before the store has hydrated", async () => {
    localStorage.setItem("wasser-settings", JSON.stringify({ requireTls: true }));
    const { tlsRequired } = await import("./transportPolicy");
    expect(tlsRequired()).toBe(true);
  });

  it("is off by default, and tells its followers only when it moves", async () => {
    const { applyTransportPolicy, onTransportPolicyChange, tlsRequired } = await import("./transportPolicy");
    expect(tlsRequired()).toBe(false);
    const moved = vi.fn();
    const stop = onTransportPolicyChange(moved);
    applyTransportPolicy({ requireTls: false });
    expect(moved).not.toHaveBeenCalled();
    applyTransportPolicy({ requireTls: true });
    applyTransportPolicy({ requireTls: true });
    expect(moved).toHaveBeenCalledTimes(1);
    expect(tlsRequired()).toBe(true);
    stop();
    applyTransportPolicy({});
    expect(moved).toHaveBeenCalledTimes(1);
    expect(tlsRequired()).toBe(false);
  });
});
