import { afterEach, describe, expect, it } from "vitest";
import { zarrTimingEnabled } from "./timing";

const g = globalThis as { __ZARR_TIMING__?: unknown };

afterEach(() => {
  delete g.__ZARR_TIMING__;
});

describe("zarrTimingEnabled", () => {
  it("is off by default and only on for an explicit `true`", () => {
    expect(zarrTimingEnabled()).toBe(false);
    g.__ZARR_TIMING__ = 1;
    expect(zarrTimingEnabled()).toBe(false);
    g.__ZARR_TIMING__ = "true";
    expect(zarrTimingEnabled()).toBe(false);
    g.__ZARR_TIMING__ = true;
    expect(zarrTimingEnabled()).toBe(true);
  });
});

describe("noteTransport", () => {
  it("says what an origin speaks once, warns for HTTP/1.1, and keeps it per origin", async () => {
    const { vi } = await import("vitest");
    const { noteTransport, resetZarrTransportStats, zarrTransportStats } = await import("./timing");
    resetZarrTransportStats();
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      expect(noteTransport("https://a.example/bucket/x/", "h2", true)).toContain("https://a.example answers over h2");
      expect(noteTransport("https://a.example/bucket/y/", "h2", true)).toBeNull();
      expect(noteTransport("http://b.example:9000/bucket/", "http/1.1", true)).toContain("six requests");
      expect(info).toHaveBeenCalledTimes(1);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(zarrTransportStats.origins).toEqual({
        "https://a.example": "h2",
        "http://b.example:9000": "http/1.1",
      });
      // A request nobody sampled says nothing about the origin.
      expect(noteTransport("https://c.example/", null, false)).toBeNull();
      expect(zarrTransportStats.origins["https://c.example"]).toBeUndefined();
    } finally {
      info.mockRestore();
      warn.mockRestore();
      resetZarrTransportStats();
    }
  });

  it("says once that the protocol is hidden, and corrects itself when it shows", async () => {
    const { vi } = await import("vitest");
    const { noteTransport, resetZarrTransportStats, zarrTransportStats } = await import("./timing");
    resetZarrTransportStats();
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    try {
      const lines = Array.from({ length: 10 }, () => noteTransport("https://d.example/", null, true));
      expect(lines.filter(Boolean)).toHaveLength(1);
      expect(lines.find(Boolean)).toContain("Timing-Allow-Origin");
      expect(zarrTransportStats.origins["https://d.example"]).toBe("not exposed");
      expect(noteTransport("https://d.example/", "h3", true)).toContain("h3");
      expect(zarrTransportStats.origins["https://d.example"]).toBe("h3");
    } finally {
      info.mockRestore();
      resetZarrTransportStats();
    }
  });
});
