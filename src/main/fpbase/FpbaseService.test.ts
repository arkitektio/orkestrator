import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { FpbaseService } from "./FpbaseService";

const DYES = [
  { slug: "dapi-default", name: "DAPI", exMax: 359, emMax: 461, spectra: [{ id: "222", subtype: "AB" }, { id: "223", subtype: "EM" }] },
  { slug: "dapi-like-default", name: "DAPI like", exMax: 1, emMax: 2, spectra: [{ id: "1", subtype: "EM" }] },
  { slug: "dapi-bare-default", name: "DAPI bare", exMax: 1, emMax: 2, spectra: [] },
];

const harness = () => {
  const dir = mkdtempSync(join(tmpdir(), "orkestrator-fpbase-"));
  const fetch = vi.fn(async (_url: string, init: { body: string }) => {
    const { query, variables } = JSON.parse(init.body);
    if (query.includes("allProteins")) return Response.json({ data: { allProteins: { edges: [] } } });
    if (query.includes("dyes")) return Response.json({ data: { dyes: DYES } });
    const subtype = variables.id === 222 ? "AB" : "EM";
    return Response.json({ data: { spectrum: { subtype, data: [[310, 1], [300, 0.5]] } } });
  });
  const make = () =>
    new FpbaseService(
      { handleChannel: () => undefined },
      { userData: () => dir, fetch: fetch as unknown as typeof globalThis.fetch },
    );
  return { make, fetch };
};

describe("FpbaseService", () => {
  it("finds the very name first, and nothing without a spectrum", async () => {
    const found = await harness().make().search("dapi");
    expect(found.map(({ name }) => name)).toEqual(["DAPI", "DAPI like"]);
    expect(found[0].accession).toBe("dye/dapi-default");
  });
  it("fetches a spectrum once, and has it after a restart", async () => {
    const { make, fetch } = harness();
    const spectrum = await make().fetched("dye/dapi-default");
    // No excitation was measured: its absorption, in order.
    expect(spectrum.excitation).toEqual([[300, 0.5], [310, 1]]);
    const asked = fetch.mock.calls.length;
    expect(await make().fetched("dye/dapi-default")).toEqual(spectrum);
    expect(fetch).toHaveBeenCalledTimes(asked);
  });
  it("says when FPbase does not have it", async () => {
    await expect(harness().make().fetched("dye/nothing-default")).rejects.toThrow("no dye/nothing-default");
  });
});
