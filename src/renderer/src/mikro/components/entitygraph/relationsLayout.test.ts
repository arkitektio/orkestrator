import { describe, expect, it } from "vitest";
import type { Picture } from "./pictures";
import { FOOTPRINT, relationsLayout } from "./relationsLayout";

const thing = (id: string) => ({ type: "thing", id, node: { key: id } as never, root: false, data: 0 }) as Picture["nodes"][number];

const picture: Picture = {
  nodes: ["brain", "s1", "s2", "n7"].map(thing),
  edges: [
    { id: "a", source: "brain", target: "s1", style: "part", carries: ["s1"] },
    { id: "b", source: "brain", target: "s2", style: "part", carries: ["s2"] },
    { id: "c", source: "s1", target: "n7", style: "relation", label: "Synapses onto", directed: true, carries: [] },
  ],
};

const distance = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

describe("the relations layout", () => {
  it("places every node clear of the others, with no axis", () => {
    const at = relationsLayout(picture, ["s1"]);
    expect([...at.keys()].sort()).toEqual(["brain", "n7", "s1", "s2"]);
    const ids = [...at.keys()];
    for (const a of ids) for (const b of ids) if (a < b) expect(distance(at.get(a)!, at.get(b)!)).toBeGreaterThan(FOOTPRINT * 0.9);
  });

  it("keeps what is on screen where it is", () => {
    const first = relationsLayout(picture, ["s1"]);
    expect(relationsLayout(picture, ["s1"], first)).toEqual(first);
  });
});
