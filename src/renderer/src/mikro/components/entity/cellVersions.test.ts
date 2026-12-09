import { describe, expect, it } from "vitest";
import { cellVersions } from "./cellVersions";

const save = (date: string, attributes: Record<string, unknown>, sub = "u1") => ({ date, attributes, user: { sub } });

describe("cellVersions", () => {
  it("lists the values one attribute held, newest first", () => {
    const versions = cellVersions(
      [save("2026-01-03", { lot: "B", volume: 2 }, "u2"), save("2026-01-01", { lot: "A" }), save("2026-01-02", { lot: "A", volume: 1 })],
      "lot",
    );
    expect(versions).toEqual([
      { value: "B", since: "2026-01-03", by: "u2" },
      { value: "A", since: "2026-01-01", by: "u1" },
    ]);
  });

  it("skips saves that left it as it was and the time before it was first set", () => {
    const versions = cellVersions([save("2026-01-01", { lot: "A" }), save("2026-01-02", { lot: "A", volume: 1 }), save("2026-01-03", { lot: "A", volume: 3 })], "volume");
    expect(versions.map((version) => version.value)).toEqual([3, 1]);
  });

  it("keeps a clearing as a version", () => {
    const versions = cellVersions([save("2026-01-01", { volume: 1 }), save("2026-01-02", { volume: null })], "volume");
    expect(versions.map((version) => version.value)).toEqual([null, 1]);
  });

  it("has no versions for an attribute never set", () => {
    expect(cellVersions([save("2026-01-01", { lot: "A" })], "volume")).toEqual([]);
  });
});
