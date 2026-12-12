import { describe, expect, it } from "vitest";
import { EntityGraphEdgeKind, type EntityGraphFragment, EntityGraphNodeKind, InstanceVerb, RoleDirection } from "../../api/graphql";
import { mergeEntityGraph } from "./entityGraph";
import { centerOnSpine, partsPicture, spineOf } from "./pictures";

type N = EntityGraphFragment["nodes"][number];
type E = EntityGraphFragment["edges"][number];

const kind = (id: string, label: string) => ({ id, key: label.toLowerCase(), label, category: "SPECIMEN" }) as N["entityKind"];
const thing = (id: string, name: string, k = kind("slice", "Slice")): N =>
  ({ key: `entity:${id}`, kind: EntityGraphNodeKind.Entity, id, name, depth: 0, hasMore: false, coded: false, entityKind: k }) as N;
const event = (id: string, name: string, start: string): N =>
  ({ key: `event:${id}`, kind: EntityGraphNodeKind.Event, id, name, depth: 1, hasMore: false, coded: false, start }) as N;
const data = (id: string): N => ({ key: `dataset:${id}`, kind: EntityGraphNodeKind.Data, id, name: `data ${id}`, depth: 2, hasMore: false, coded: false }) as N;
const takes = (entity: string, ev: string, direction: RoleDirection, role = "x"): E =>
  ({ key: `p:${entity}:${ev}`, kind: EntityGraphEdgeKind.Participates, source: `entity:${entity}`, target: `event:${ev}`, role, direction }) as E;
const partOf = (part: string, whole: string): E =>
  ({ key: `w:${part}`, kind: EntityGraphEdgeKind.PartOf, source: `entity:${part}`, target: `entity:${whole}` }) as E;

/** A mouse perfused; its brain cut into six slices; four of them stained, one of those mounted and imaged. */
const demo = () => {
  const slices = ["s1", "s2", "s3", "s4", "s5", "s6"].map((id) => thing(id, id.toUpperCase()));
  const nodes: N[] = [
    thing("mouse", "Mouse", kind("mouse", "Mouse")),
    thing("brain", "Brain", kind("brain", "Brain")),
    thing("ab", "anti-GFP", kind("ab", "Antibody")),
    ...slices,
    event("perf", "Perfusion", "2026-01-01"),
    event("cut", "Vibratome", "2026-01-02"),
    event("stain", "Immunostaining", "2026-01-03"),
    event("mount", "Mounting", "2026-01-04"),
    data("d1"),
  ];
  const edges: E[] = [
    partOf("brain", "mouse"),
    ...slices.map((s) => partOf(s.id, "brain")),
    takes("mouse", "perf", RoleDirection.Through),
    takes("brain", "cut", RoleDirection.Through),
    ...slices.map((s) => takes(s.id, "cut", RoleDirection.Out)),
    ...["s1", "s2", "s3", "s4"].map((s) => takes(s, "stain", RoleDirection.Through)),
    takes("ab", "stain", RoleDirection.In),
    takes("s4", "mount", RoleDirection.Through),
    { key: "m", kind: EntityGraphEdgeKind.Mentions, source: "entity:s4", target: "dataset:d1", verb: InstanceVerb.Measures, event: "mount" } as E,
  ];
  return mergeEntityGraph(null, { roots: ["entity:s4"], nodes, edges, truncated: false });
};

const pairs = (picture: ReturnType<typeof partsPicture>) => picture.edges.map((edge) => `${edge.source} > ${edge.target}${edge.label ? ` (${edge.label})` : ""}`).sort();

describe("parts picture", () => {
  it("is a tree of wholes and parts, with the data about each counted on it", () => {
    const picture = partsPicture(demo());
    expect(pairs(picture)).toEqual(["entity:brain > entity:s4", "entity:brain > group:entity:brain:slice", "entity:mouse > entity:brain"].sort());
    const s4 = picture.nodes.find((node) => node.id === "entity:s4");
    expect(s4?.type === "thing" && s4.data).toBe(1);
  });
});

describe("the start's spine", () => {
  it("is the chain of wholes in the parts", () => {
    const state = demo();
    expect([...spineOf(state, partsPicture(state)).nodes].sort()).toEqual(["entity:brain", "entity:mouse", "entity:s4"]);
  });

  it("puts the spine down the middle and the rest beside it, on the side it was on", () => {
    const size = { width: 100, height: 40 };
    const placed = centerOnSpine(
      new Map([
        ["a", { x: 0, y: 0 }],
        ["b", { x: 300, y: 100 }],
        ["left", { x: 120, y: 100 }],
        ["right", { x: 500, y: 100 }],
      ]),
      new Map(["a", "b", "left", "right"].map((id) => [id, size])),
      new Set(["a", "b"]),
      20,
    );
    expect(placed.get("a")).toEqual({ x: -50, y: 0 });
    expect(placed.get("b")).toEqual({ x: -50, y: 100 });
    expect(placed.get("left")!.x + 100).toBeLessThan(-50);
    expect(placed.get("right")!.x).toBeGreaterThan(50);
  });
});
