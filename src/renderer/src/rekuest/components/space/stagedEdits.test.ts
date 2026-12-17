import { describe, expect, it } from "vitest";
import type { Affine } from "@/core/model/affine";
import type { SpacePlacementFragment } from "../../api/graphql";
import { NO_EDITS, type StagedEdits, applyEdits, changedAgents, isEmpty, savePlan, settle, stagedRange, stagedSeat, without } from "./stagedEdits";
import { seatFromLocal } from "./stageMath";
import { Matrix4 } from "three";

type Placement = SpacePlacementFragment;

const at = (x: number, y = 0, z = 0): Affine => [
  [1, 0, 0, x],
  [0, 1, 0, y],
  [0, 0, 1, z],
  [0, 0, 0, 1],
];

type SlotSpec = { id: string; dynamic?: boolean; sitting?: string[] };
const placement = (agent: string, over: Partial<Placement> = {}, slots: SlotSpec[] = []): Placement =>
  ({
    __typename: "Placement",
    id: `p-${agent}`,
    name: agent,
    role: "place",
    agent: {
      __typename: "Agent",
      id: agent,
      name: agent,
      connected: false,
      kind: "THING",
      placeable: true,
      extent: [0.5, 0.5, 0.5],
      defaultBlok: null,
      thing: null,
      slots: slots.map((slot) => ({
        __typename: "Slot",
        id: slot.id,
        name: slot.id,
        affineMatrix: at(0, 0.5, 0),
        extent: null,
        seatTolerance: null,
        dynamic: slot.dynamic ?? false,
        placements: (slot.sitting ?? []).map((sitter) => ({ __typename: "Placement", id: `p-${sitter}`, agent: { __typename: "Agent", id: sitter } })),
        fill: null,
      })),
    },
    on: null,
    slot: null,
    affineMatrix: at(0),
    ...over,
  }) as Placement;

const edits = (over: Partial<StagedEdits>): StagedEdits => ({ ...NO_EDITS, ...over });

// A rack with one fixed slot a plate sits in, and a bench, on the floor.
const rack = placement("rack", {}, [{ id: "r1", sitting: ["plate"] }, { id: "r2" }]);
const plate = placement("plate", {
  on: { __typename: "Agent", id: "rack", name: "rack" },
  slot: { __typename: "Slot", id: "r1", name: "r1", affineMatrix: at(0, 0.5, 0), dynamic: false },
  affineMatrix: at(0),
});
const bench = placement("bench", { affineMatrix: at(3) });
const server = [rack, plate, bench];

const byAgent = (placements: readonly Placement[]) => new Map(placements.map((entry) => [entry.agent.id, entry]));

describe("applyEdits", () => {
  it("is the server's room itself while nothing is staged", () => {
    expect(applyEdits(server, NO_EDITS)).toBe(server);
  });

  it("lays a staged seat over what the server says, and frees the slot it left", () => {
    const seat = stagedSeat(server, at(1, 0.9, 0), { on: "bench" });
    const drawn = byAgent(applyEdits(server, edits({ seats: new Map([["plate", seat]]) })));
    expect(drawn.get("plate")).toMatchObject({ on: { id: "bench" }, slot: null, affineMatrix: at(1, 0.9, 0) });
    const r1 = drawn.get("rack")!.agent.slots.find((slot) => slot.id === "r1")!;
    expect(r1.placements).toEqual([]);
  });

  it("fills the fixed slot a thing was staged into", () => {
    const seat = stagedSeat(server, at(0), { slot: "r2" });
    expect(seat.on?.id).toBe("rack");
    const drawn = byAgent(applyEdits(server, edits({ seats: new Map([["bench", seat]]) })));
    expect(drawn.get("rack")!.agent.slots.find((slot) => slot.id === "r2")!.placements.map((entry) => entry.agent.id)).toEqual(["bench"]);
  });

  it("drops a spot made on a bench once what stood on it moved away", () => {
    const counter = placement("counter", {}, [{ id: "spot 1", dynamic: true, sitting: ["cup"] }]);
    const cup = placement("cup", {
      on: { __typename: "Agent", id: "counter", name: "counter" },
      slot: { __typename: "Slot", id: "spot 1", name: "spot 1", affineMatrix: at(0, 0.5, 0), dynamic: true },
    });
    const drawn = byAgent(applyEdits([counter, cup], edits({ seats: new Map([["cup", stagedSeat([counter, cup], at(5), {})]]) })));
    expect(drawn.get("counter")!.agent.slots).toEqual([]);
  });

  it("hides what was taken out with what sits on it", () => {
    const drawn = applyEdits(server, edits({ removed: new Set(["rack"]) }));
    expect(drawn.map((entry) => entry.agent.id)).toEqual(["bench"]);
  });

  it("draws what was dropped in, and a new size", () => {
    const lamp = placement("lamp", { id: "staged:lamp" });
    const drawn = byAgent(applyEdits(server, edits({ added: new Map([["lamp", lamp]]), extents: new Map([["bench", [2, 1, 1] as const]]) })));
    expect(drawn.has("lamp")).toBe(true);
    expect(drawn.get("bench")!.agent.extent).toEqual([2, 1, 1]);
  });

  it("keeps a staged seat when the server's answer for that thing changes live", () => {
    const seat = stagedSeat(server, at(7), {});
    const moved = [rack, plate, { ...bench, affineMatrix: at(-2) }];
    expect(byAgent(applyEdits(moved, edits({ seats: new Map([["bench", seat]]) }))).get("bench")!.affineMatrix).toEqual(at(7));
  });
});

describe("seatFromLocal on a staged carrier's top", () => {
  it("stays on the carrier: no spot is made before Save", () => {
    const seat = stagedSeat(server, at(1, 0.9, 0), { on: "bench" });
    const drawn = byAgent(applyEdits(server, edits({ seats: new Map([["plate", seat]]) })));
    expect(seatFromLocal(drawn.get("plate")!, new Matrix4().makeTranslation(1.1, 0.9, 0)).seat).toEqual({ on: "bench" });
  });
});

describe("savePlan", () => {
  it("writes sizes first, then carriers before what sits on them, then take-outs", () => {
    const { steps } = savePlan(
      server,
      edits({
        seats: new Map([
          ["plate", stagedSeat(server, at(0.2, 0.9, 0), { on: "bench" })],
          ["bench", stagedSeat(server, at(4), {})],
        ]),
        extents: new Map([["bench", [2, 1, 1] as const]]),
        removed: new Set(["rack"]),
      }),
    );
    expect(steps.map((step) => `${step.kind}:${step.agent}`)).toEqual(["resize:bench", "place:bench", "place:plate", "takeOut:rack"]);
    expect(steps[2]).toMatchObject({ kind: "place", seat: { on: "bench" } });
  });

  it("sends a fixed slot by the slot", () => {
    const { steps } = savePlan(server, edits({ seats: new Map([["bench", stagedSeat(server, at(0), { slot: "r2" })]]) }));
    expect(steps).toEqual([expect.objectContaining({ kind: "place", agent: "bench", seat: { slot: "r2" } })]);
  });

  it("takes out by name what was staged onto a thing that leaves, which the server would leave behind", () => {
    const { steps } = savePlan(server, edits({ seats: new Map([["bench", stagedSeat(server, at(0), { slot: "r2" })]]), removed: new Set(["rack"]) }));
    expect(steps.map((step) => `${step.kind}:${step.agent}`)).toEqual(["takeOut:rack", "takeOut:bench"]);
  });

  it("writes nothing for a thing dropped in and taken out again, and says it is covered", () => {
    const lamp = placement("lamp", { id: "staged:lamp" });
    const { steps, covers } = savePlan(server, edits({ added: new Map([["lamp", lamp]]), seats: new Map([["lamp", stagedSeat(server, at(1), {})]]), removed: new Set(["lamp"]) }));
    expect(steps).toEqual([]);
    expect(covers.has("lamp")).toBe(true);
  });
});

describe("settle", () => {
  it("lets go of each edit as its write went through", () => {
    const staged = edits({ seats: new Map([["bench", stagedSeat(server, at(4), {})]]), removed: new Set(["rack"]) });
    const { steps, covers } = savePlan(server, staged);
    const after = steps.reduce(settle, staged);
    expect(changedAgents(after).size).toBe(0);
    expect(changedAgents(without(staged, covers)).size).toBe(0);
  });
});

describe("drive ranges", () => {
  it("are staged edits: counted, saved as their own step, and let go once written", () => {
    const staged = edits({ ranges: new Map([["bench", [1.2, 0.8] as const]]) });
    expect(isEmpty(staged)).toBe(false);
    expect(changedAgents(staged)).toEqual(new Set(["bench"]));
    const { steps, covers } = savePlan([rack, bench], staged);
    expect(steps).toEqual([{ kind: "range", agent: "bench", floor: [1.2, 0.8] }]);
    expect(isEmpty(steps.reduce(settle, staged))).toBe(true);
    expect(isEmpty(without(staged, covers))).toBe(true);
  });

  it("are drawn over what the room says, keeping where the box sits; cleared, none until Save", () => {
    const kept = { extent: [2, 0, 2], affineMatrix: [[1, 0, 0, 3], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]] };
    expect(stagedRange(kept, [1, 0.5])).toEqual({ extent: [1, 0, 0.5], affineMatrix: kept.affineMatrix });
    expect(stagedRange(null, [1, 0.5])).toEqual({ extent: [1, 0, 0.5] });
    expect(stagedRange(kept, null)).toBeNull();
  });
});
