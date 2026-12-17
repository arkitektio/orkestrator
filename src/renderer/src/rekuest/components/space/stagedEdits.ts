import type { Affine } from "@/core/model/affine";
import type { SpacePlacementFragment } from "../../api/graphql";
import { carriedBy } from "./stageMath";

type Placement = SpacePlacementFragment;

/**
 * What is done on the stage before Save: nothing is written while things are moved, turned,
 * resized, dropped in or taken out. The room as the server has it keeps arriving live; these
 * edits are laid over it (`applyEdits`), and Save writes them (`savePlan`).
 */

/** Where a thing is put on the stage: its pose, and what carries it in which slot (the fragment's own shapes). */
export type StagedSeat = {
  affineMatrix: Affine;
  on: Placement["on"];
  slot: Placement["slot"];
};

export type StagedEdits = {
  /** By agent: where it was put. */
  seats: ReadonlyMap<string, StagedSeat>;
  /** By agent: the size its box was given. */
  extents: ReadonlyMap<string, readonly [number, number, number]>;
  /** By agent: what was dropped in from outside the room, as the stage draws it until Save. */
  added: ReadonlyMap<string, Placement>;
  /** What was taken out (what sits on it goes with it). */
  removed: ReadonlySet<string>;
  /** By robot: how far around where it is placed it may drive, width × depth in meters; null: what its app declared. */
  ranges: ReadonlyMap<string, StagedRange>;
};

/** A drive range as it is staged: the floor's width and depth in meters, or null for what the app declared. */
export type StagedRange = readonly [width: number, depth: number] | null;

export const NO_EDITS: StagedEdits = { seats: new Map(), extents: new Map(), added: new Map(), removed: new Set(), ranges: new Map() };

export const isEmpty = (edits: StagedEdits) =>
  edits.seats.size === 0 && edits.extents.size === 0 && edits.added.size === 0 && edits.removed.size === 0 && edits.ranges.size === 0;

/** How many things an edit touches: what the Save bar counts. */
export const changedAgents = (edits: StagedEdits): Set<string> =>
  new Set([...edits.seats.keys(), ...edits.extents.keys(), ...edits.added.keys(), ...edits.removed, ...edits.ranges.keys()]);

/**
 * A robot's drive range as the stage draws it: a staged one over what the room says. The box
 * keeps where its origin is; cleared, it is drawn as none until Save brings the app's back.
 */
export const stagedRange = <R extends { extent: number[]; affineMatrix?: unknown }>(range: R | null | undefined, staged: StagedRange): R | null =>
  staged === null ? null : ({ ...(range ?? {}), extent: [staged[0], 0, staged[1]] } as R);

/**
 * The seat for a staged pose: `seat` as the stage's maths names it (`on` a carrier, or a fixed
 * `slot` of one) resolved to the shapes a placement carries, from the room as it is drawn.
 */
export const stagedSeat = (placements: readonly Placement[], pose: Affine, seat: { on?: string; slot?: string }): StagedSeat => {
  if (seat.slot) {
    for (const carrier of placements) {
      const slot = carrier.agent.slots.find((candidate) => candidate.id === seat.slot);
      if (slot) {
        return {
          affineMatrix: pose,
          on: { __typename: "Agent", id: carrier.agent.id, name: carrier.agent.name },
          slot: { __typename: "Slot", id: slot.id, name: slot.name, affineMatrix: slot.affineMatrix, dynamic: slot.dynamic },
        };
      }
    }
  }
  if (seat.on) {
    const carrier = placements.find((placement) => placement.agent.id === seat.on);
    return { affineMatrix: pose, on: { __typename: "Agent", id: seat.on, name: carrier?.agent.name ?? "" }, slot: null };
  }
  return { affineMatrix: pose, on: null, slot: null };
};

/** Everything a take-out hides: what was taken out and what sits on it, in the room as drawn. */
const hiddenBy = (placements: readonly Placement[], removed: ReadonlySet<string>): Set<string> => {
  const hidden = new Set<string>();
  for (const agent of removed) carriedBy(placements, agent).forEach((id) => hidden.add(id));
  return hidden;
};

/**
 * The room as the stage draws it: the server's placements with the edits laid over them. A
 * staged seat wins over whatever arrives live for that thing; a thing taken out is gone with
 * what sits on it; each carrier's slots say who sits in them now, so a slot left is free and
 * one taken is full. Without edits, the server's array itself.
 */
export const applyEdits = (server: readonly Placement[], edits: StagedEdits): Placement[] => {
  if (isEmpty(edits)) return server as Placement[];
  const onServer = new Set(server.map((placement) => placement.agent.id));
  const all = [...server, ...[...edits.added.values()].filter((placement) => !onServer.has(placement.agent.id))];
  const seated = all.map((placement) => {
    const seat = edits.seats.get(placement.agent.id);
    const extent = edits.extents.get(placement.agent.id);
    if (!seat && !extent) return placement;
    return {
      ...placement,
      ...(seat ?? {}),
      ...(extent ? { agent: { ...placement.agent, extent: [...extent], placeable: true } } : {}),
    };
  });
  const hidden = hiddenBy(seated, edits.removed);
  const shown = seated.filter((placement) => !hidden.has(placement.agent.id));

  // Who sits in each slot now. Only slots a staged seat or a take-out touched are rebuilt.
  const occupants = new Map<string, string[]>();
  for (const placement of shown) {
    if (placement.slot) occupants.set(placement.slot.id, [...(occupants.get(placement.slot.id) ?? []), placement.agent.id]);
  }
  const touched = new Set([...edits.seats.keys(), ...edits.added.keys(), ...hidden]);
  return shown.map((placement) => {
    const slots = placement.agent.slots;
    const stale = slots.some(
      (slot) =>
        slot.placements.some((entry) => touched.has(entry.agent.id)) || (occupants.get(slot.id) ?? []).some((agent) => touched.has(agent)),
    );
    if (!stale) return placement;
    const now = slots.flatMap((slot) => {
      const sitting = occupants.get(slot.id) ?? [];
      // A spot made on a bench lasts as long as something stands on it.
      if (slot.dynamic && sitting.length === 0 && slot.placements.length > 0) return [];
      const kept = slot.placements.filter((entry) => sitting.includes(entry.agent.id));
      const arrived = sitting
        .filter((agent) => !kept.some((entry) => entry.agent.id === agent))
        .map((agent) => ({ __typename: "Placement" as const, id: `staged:${agent}`, agent: { __typename: "Agent" as const, id: agent } }));
      return [{ ...slot, placements: [...kept, ...arrived] }];
    });
    return { ...placement, agent: { ...placement.agent, slots: now } };
  });
};

/** One write of Save, and which edit it settles once it went through. */
export type SaveStep =
  | { kind: "resize"; agent: string; extent: readonly [number, number, number] }
  | { kind: "place"; agent: string; placement: Placement; seat: { on?: string; slot?: string } }
  | { kind: "takeOut"; agent: string }
  | { kind: "range"; agent: string; floor: StagedRange };

/** How a staged placement is sent: in a fixed slot by the slot, on a carrier's top by the carrier, else in the room. */
const seatInput = (placement: Placement): { on?: string; slot?: string } => {
  if (placement.slot && !placement.slot.dynamic) return { slot: placement.slot.id };
  if (placement.on) return { on: placement.on.id };
  return {};
};

/**
 * The writes Save makes, in an order the server can follow: sizes first (a thing without one
 * cannot be put down), then every staged placement, carriers before what sits on them, then
 * the take-outs. A thing moved off a carrier is put down before the carrier leaves, so it
 * stays; one moved onto it leaves with it. Something only dropped in and taken out again
 * writes nothing.
 */
export const savePlan = (server: readonly Placement[], edits: StagedEdits): { steps: SaveStep[]; covers: Set<string> } => {
  const drawn = applyEdits(server, edits);
  const byAgent = new Map(drawn.map((placement) => [placement.agent.id, placement]));
  const onServer = new Set(server.map((placement) => placement.agent.id));
  const steps: SaveStep[] = [];

  for (const [agent, extent] of edits.extents) {
    if (byAgent.has(agent)) steps.push({ kind: "resize", agent, extent });
  }
  // A range belongs to the robot, not its seat: written whatever else changed.
  for (const [agent, floor] of edits.ranges) {
    if (byAgent.has(agent)) steps.push({ kind: "range", agent, floor });
  }

  const depth = (agent: string, seen = new Set<string>()): number => {
    const carrier = byAgent.get(agent)?.on?.id;
    if (!carrier || seen.has(carrier) || !byAgent.has(carrier)) return 0;
    seen.add(agent);
    return 1 + depth(carrier, seen);
  };
  const placed = [...new Set([...edits.seats.keys(), ...edits.added.keys()])]
    .filter((agent) => byAgent.has(agent))
    .sort((a, b) => depth(a) - depth(b));
  for (const agent of placed) {
    const placement = byAgent.get(agent)!;
    steps.push({ kind: "place", agent, placement, seat: seatInput(placement) });
  }

  // Taken out on the stage: the server takes out what sits on a thing by ITS record, so a thing
  // staged onto one that leaves is taken out by name too.
  const seated = server.map((placement) => {
    const seat = edits.seats.get(placement.agent.id);
    return seat ? { ...placement, ...seat } : placement;
  });
  const leaving = new Set<string>();
  for (const agent of edits.removed) {
    if (!onServer.has(agent)) continue;
    steps.push({ kind: "takeOut", agent });
    carriedBy(server, agent).forEach((id) => leaving.add(id));
  }
  const hidden = hiddenBy(seated, edits.removed);
  for (const agent of hidden) {
    if (onServer.has(agent) && !edits.removed.has(agent) && !leaving.has(agent)) steps.push({ kind: "takeOut", agent });
  }
  // Once every step went through, nothing of these is left to save: also what was staged on a
  // thing that was then taken out, which writes nothing.
  return { steps, covers: new Set([...changedAgents(edits)].filter((agent) => byAgent.has(agent) || hidden.has(agent) || !onServer.has(agent))) };
};

/** The edits without anything of `agents`: what Save leaves once it wrote all of theirs. */
export const without = (edits: StagedEdits, agents: ReadonlySet<string>): StagedEdits => {
  const keep = <V>(map: ReadonlyMap<string, V>) => new Map([...map].filter(([agent]) => !agents.has(agent)));
  return {
    seats: keep(edits.seats),
    extents: keep(edits.extents),
    added: keep(edits.added),
    removed: new Set([...edits.removed].filter((agent) => !agents.has(agent))),
    ranges: keep(edits.ranges),
  };
};

/** The edits left once `step` went through. */
export const settle = (edits: StagedEdits, step: SaveStep): StagedEdits => {
  const without = <V>(map: ReadonlyMap<string, V>, key: string) => {
    const next = new Map(map);
    next.delete(key);
    return next;
  };
  if (step.kind === "resize") return { ...edits, extents: without(edits.extents, step.agent) };
  if (step.kind === "range") return { ...edits, ranges: without(edits.ranges, step.agent) };
  if (step.kind === "place") return { ...edits, seats: without(edits.seats, step.agent), added: without(edits.added, step.agent) };
  const removed = new Set(edits.removed);
  removed.delete(step.agent);
  return { ...edits, removed };
};
