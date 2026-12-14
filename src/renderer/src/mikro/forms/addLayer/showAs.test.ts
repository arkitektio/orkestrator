import { describe, expect, it } from "vitest";

import type { Entry } from "./candidates";
import { showAsOf } from "./showAs";

const evidence = (kind: string, weight: number, summary: string) => ({ rule: "axes", kind, weight, summary });

const dataset = (lenses: { key: string; label: string; kinds: string[]; scores: Record<string, number> }[]): Entry =>
  ({
    kind: "dataset",
    nodeKey: "ArrayDataset:1",
    name: "mask",
    lenses: lenses.map((lens) => ({
      key: lens.key,
      label: lens.label,
      kinds: lens.kinds,
      lens: { id: lens.key },
      suggestion: {
        kinds: lens.kinds,
        suggestions: Object.entries(lens.scores).map(([kind, score]) => ({
          kind,
          score,
          evidence: [evidence(kind, score, `${kind} because of its axes`)],
        })),
      },
    })),
  }) as unknown as Entry;

describe("showAsOf", () => {
  it("offers every kind, the engine's pick first and suggested, the rest rated below it", () => {
    const { ways, parts } = showAsOf(
      dataset([{ key: "full", label: "full", kinds: ["LABEL", "INTENSITY", "VOLUME"], scores: { LABEL: 4, INTENSITY: 2, VOLUME: 0.5 } }]),
    );
    expect(ways.map((way) => [way.target.type === "lens" && way.target.kind, way.suggested, way.rating])).toEqual([
      ["LABEL", true, 3],
      ["INTENSITY", false, 2],
      ["VOLUME", false, 1],
    ]);
    // Why it is suggested, read off the strongest evidence for that kind.
    expect(ways[0].hint).toBe("LABEL because of its axes");
    expect(parts).toEqual([]);
  });

  it("falls back on what the kind is when nothing argued for it", () => {
    const { ways } = showAsOf(dataset([{ key: "full", label: "full", kinds: ["INTENSITY", "RGB"], scores: { INTENSITY: 1 } }]));
    expect(ways[1].hint).not.toBe("");
    expect(ways[1]).toMatchObject({ suggested: false, rating: 1 });
  });

  it("offers a dataset's parts, each the way the engine would show it", () => {
    const { parts } = showAsOf(
      dataset([
        { key: "full", label: "full", kinds: ["INTENSITY"], scores: { INTENSITY: 1 } },
        { key: "crop", label: "crop — y × x", kinds: ["LABEL", "INTENSITY"], scores: { LABEL: 3 } },
      ]),
    );
    expect(parts).toHaveLength(1);
    expect(parts[0]).toMatchObject({ key: "crop", label: "crop — y × x", hint: "Segmentation", suggested: false });
    expect(parts[0].target).toMatchObject({ type: "lens", kind: "LABEL" });
  });

  it("offers a mesh one way", () => {
    const { ways } = showAsOf({ kind: "mesh", name: "cells", nodeKey: "MeshCollection:1" } as unknown as Entry);
    expect(ways).toEqual([expect.objectContaining({ suggested: true, target: { type: "container" } })]);
  });
});
