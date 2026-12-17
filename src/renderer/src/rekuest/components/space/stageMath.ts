import { Box3, Euler, Matrix4, Quaternion, Vector3 } from "three";
import { type Affine, fromMatrix4, toMatrix4 } from "@/core/model/affine";

/**
 * The room stage's arithmetic, apart from the canvas: how big a thing is drawn,
 * and the pose a drop or a new surface gets. Poses are 4x4 affines, row-major,
 * in meters with Y up; a thing's origin is its base centre.
 */

/** What a thing without a footprint is drawn as: a 20 cm cube, so it can still be grabbed. */
export const DEFAULT_BOX: readonly [number, number, number] = [0.2, 0.2, 0.2];

/** The smallest a side is drawn, so a flat surface (a 0 mm tabletop) still has a face to drop on. */
const MIN_SIDE = 0.005;

/** A thing's box as [width (x), height (y), depth (z)] in meters: its footprint, else the default. */
export const boxOf = (footprint: unknown): [number, number, number] => {
  if (Array.isArray(footprint) && footprint.length === 3 && footprint.every((value) => typeof value === "number" && Number.isFinite(value) && value >= 0)) {
    return footprint.map((value) => Math.max(MIN_SIDE, value)) as [number, number, number];
  }
  return [...DEFAULT_BOX];
};

/** Whether `value` is a pose: four rows of four finite numbers. */
export const isAffine = (value: unknown): value is Affine =>
  Array.isArray(value) &&
  value.length === 4 &&
  value.every((row) => Array.isArray(row) && row.length === 4 && row.every((cell) => typeof cell === "number" && Number.isFinite(cell)));

/**
 * The pose of something put down at `point`: there, turned as it was (`previous`, when it
 * stood in this room already), else unturned.
 */
export const poseAt = (point: { x: number; y: number; z: number }, previous?: unknown): Affine => {
  const rotation = new Quaternion();
  if (isAffine(previous)) {
    const scale = new Vector3();
    toMatrix4(previous).decompose(new Vector3(), rotation, scale);
  }
  return fromMatrix4(new Matrix4().compose(new Vector3(point.x, point.y, point.z), rotation, new Vector3(1, 1, 1)));
};

/** How far apart several things dropped at once are put down, side by side along x. */
export const DROP_SPACING = 0.3;

/** Where the `index`th of several things dropped at `point` goes: in a row, the first at the point. */
export const spread = (point: { x: number; y: number; z: number }, index: number) => ({ x: point.x + index * DROP_SPACING, y: point.y, z: point.z });

/** Millimeters as typed ("1800") → meters, or null when not a number above zero. */
export const metersOf = (text: string): number | null => {
  const value = Number(text.trim().replace(",", "."));
  return Number.isFinite(value) && value > 0 ? value / 1000 : null;
};

/** A slot as the stage weighs it for a drop: where it is on its agent, how big, and what is in it. */
export type SlotLike = {
  id: string;
  name: string;
  /** None: it moves with its agent, and is where its anchor is drawn. */
  affineMatrix?: unknown;
  extent?: unknown;
  seatTolerance?: number | null;
  dynamic: boolean;
  placements: readonly { agent: { id: string } }[];
  fill?: unknown;
};

/** What the stage knows of a placement to compose poses: whose it is, its pose, what it sits on and in which slot. */
export type Seated = {
  agent: { id: string };
  affineMatrix?: unknown;
  on?: { id: string } | null;
  slot?: { affineMatrix?: unknown } | null;
};

/** How many carriers deep a placement may sit (a plate on a holder on a rack on a robot), as takt counts. */
const MAX_DEPTH = 16;

/** A slot's pose on its agent. One that moves with its agent may have none: its origin, until it is drawn at its anchor. */
export const slotPose = (pose: unknown): Matrix4 => (isAffine(pose) ? toMatrix4(pose) : new Matrix4());

/**
 * A placement's pose in its carrier's frame: its slot's pose there, then its own from the
 * slot's origin. Without a slot, its own pose (in the room, for one that sits on nothing).
 * Null when it has no position yet.
 */
export const localPose = (placement: Seated): Matrix4 | null => {
  const own = isAffine(placement.affineMatrix) ? toMatrix4(placement.affineMatrix) : null;
  if (placement.slot) {
    const slot = slotPose(placement.slot.affineMatrix);
    return own ? slot.multiply(own) : slot;
  }
  return own;
};

/**
 * Every placement's pose in the room, by agent: its pose in its carrier's frame composed
 * through what it sits on (`on`). A placement whose carrier is not in the room, or whose
 * chain is too deep or loops, stands where its own pose says. One without a pose has none.
 */
export const worldPoses = (placements: readonly Seated[]): Map<string, Matrix4> => {
  const byAgent = new Map(placements.map((placement) => [placement.agent.id, placement]));
  const world = new Map<string, Matrix4>();
  const resolve = (agent: string, depth: number): Matrix4 | null => {
    const known = world.get(agent);
    if (known) return known;
    const placement = byAgent.get(agent);
    const own = placement ? localPose(placement) : null;
    if (!placement || !own) return null;
    const carrier = placement.on?.id;
    const below = carrier && carrier !== agent && depth < MAX_DEPTH ? resolve(carrier, depth + 1) : null;
    const pose = below ? below.clone().multiply(own) : own;
    world.set(agent, pose);
    return pose;
  };
  for (const placement of placements) resolve(placement.agent.id, 0);
  return world;
};

/** `world` as a pose relative to `carrier` (its room pose): what is kept for a thing sitting on it. Without a carrier, `world` itself. */
export const relativeTo = (carrier: Matrix4 | null, world: Matrix4): Affine =>
  fromMatrix4(carrier ? carrier.clone().invert().multiply(world) : world);

/** The agent and everything sitting on it, however deep: what a drop of it may not land on. */
export const carriedBy = (placements: readonly Seated[], agent: string): Set<string> => {
  const found = new Set([agent]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const placement of placements) {
      if (placement.on && found.has(placement.on.id) && !found.has(placement.agent.id)) {
        found.add(placement.agent.id);
        grew = true;
      }
    }
  }
  return found;
};

/** How close to the floor a thing on nothing stands to count as standing on it: a millimeter. */
const FLOOR_SLOP = 0.001;

/**
 * Whether a placement rests by gravity: in a slot of another thing (`on`), or on the floor.
 * One on nothing above the floor was detached and left there by hand: it floats, and moves by gizmo.
 */
export const isResting = (placement: Seated): boolean => {
  if (placement.on) return true;
  if (!isAffine(placement.affineMatrix)) return true;
  return Math.abs(placement.affineMatrix[1]![3]!) < FLOOR_SLOP;
};

/** A pose turned by `degrees` about its own up axis (Y), where it stands. */
export const turned = (pose: Affine, degrees: number): Affine => {
  const matrix = toMatrix4(pose);
  const position = new Vector3();
  const rotation = new Quaternion();
  const scale = new Vector3();
  matrix.decompose(position, rotation, scale);
  rotation.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), (degrees * Math.PI) / 180));
  return fromMatrix4(new Matrix4().compose(position, rotation, scale));
};

/** Only the turn about the up axis of `pose`: how a thing put down stays turned (it never lands tilted). */
export const yawOf = (pose: Matrix4 | null | undefined): Quaternion => {
  if (!pose) return new Quaternion();
  const rotation = new Quaternion();
  pose.decompose(new Vector3(), rotation, new Vector3());
  const yaw = new Euler().setFromQuaternion(rotation, "YXZ").y;
  return new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw);
};

const SLACK = 1e-9;

/**
 * Whether a thing of `footprint` fits `slot`, as rekuest's `misfit` (and takt's) decide it:
 * inside its box, or with a seat tolerance, seated (width and depth within it, no taller).
 * Unknown sizes fit.
 */
export const fitsSlot = (footprint: unknown, slot: Pick<SlotLike, "extent" | "seatTolerance">): boolean => {
  const box = (value: unknown) => (Array.isArray(value) && value.length === 3 && value.every((v) => typeof v === "number") ? (value as number[]) : null);
  const thing = box(footprint);
  const room = box(slot.extent);
  if (!thing || !room) return true;
  if (slot.seatTolerance == null) return thing.every((side, axis) => side <= room[axis]! + SLACK);
  const tolerance = slot.seatTolerance;
  return [0, 2].every((axis) => Math.abs(thing[axis]! - room[axis]!) <= tolerance + SLACK) && thing[1]! <= room[1]! + SLACK;
};

/** What a drop lands on: an agent standing in the room that takes things, by dynamic slots or fixed ones. */
export type Carrier = { id: string; name: string; world: Matrix4; dynamic: boolean; slots: readonly SlotLike[] };

/** Where a dropped thing is kept: a pose, in the room or relative to what carries it, and how it sits there. */
export type Seat = { pose: Affine; world: Matrix4; on?: string; slot?: string };

const IDENTITY = (): Affine => fromMatrix4(new Matrix4());

/**
 * Where `agent` (of `footprint`) is kept when let go at `point`, turned by `turn` about the up
 * axis: on the floor there; on a thing with dynamic slots, there in its frame; on a thing with
 * fixed slots, in its free slot nearest the point that it fits (none of `claimed`, which
 * others of the same drop took). A reason, when there is no such slot.
 */
export const seatAt = ({
  point,
  turn,
  agent,
  footprint,
  carrier,
  claimed = new Set(),
}: {
  point: { x: number; y: number; z: number };
  turn: Quaternion;
  agent: string;
  footprint: unknown;
  carrier: Carrier | null;
  claimed?: ReadonlySet<string>;
}): Seat | string => {
  const world = new Matrix4().compose(new Vector3(point.x, point.y, point.z), turn, new Vector3(1, 1, 1));
  if (!carrier) return { pose: fromMatrix4(world), world };
  if (carrier.dynamic) return { pose: relativeTo(carrier.world, world), world, on: carrier.id };
  const local = new Vector3(point.x, point.y, point.z).applyMatrix4(carrier.world.clone().invert());
  let best: { slot: SlotLike; distance: number } | null = null;
  for (const slot of carrier.slots) {
    if (slot.dynamic || !isAffine(slot.affineMatrix) || claimed.has(slot.id) || slot.fill) continue;
    if (slot.placements.some((placement) => placement.agent.id !== agent)) continue;
    if (!fitsSlot(footprint, slot)) continue;
    const origin = new Vector3().setFromMatrixPosition(toMatrix4(slot.affineMatrix));
    const distance = Math.hypot(origin.x - local.x, origin.z - local.z);
    if (!best || distance < best.distance) best = { slot, distance };
  }
  if (!best) return carrier.slots.some((slot) => !slot.dynamic) ? `No free slot on ${carrier.name} that fits it` : `${carrier.name} has no slots to put it in`;
  return { pose: IDENTITY(), world: carrier.world.clone().multiply(toMatrix4(best.slot.affineMatrix as Affine)), slot: best.slot.id };
};

/** A placement as it sits now: the slot it is in (fixed or dynamic) and what carries it. */
export type InSlot = Seated & { on?: { id: string } | null; slot?: { id: string; affineMatrix?: unknown; dynamic: boolean } | null };

/**
 * How to keep `placement` where it sits, at `local` (its pose in its carrier's frame, as the
 * stage's group holds it): in its dynamic slot relative to the carrier (the slot moves along),
 * in its fixed slot from that slot's origin, on a carrier's top it was staged onto (no spot
 * made yet), or in the room.
 */
export const seatFromLocal = (placement: InSlot, local: Matrix4): { pose: Affine; seat: { on?: string; slot?: string } } => {
  if (placement.slot && placement.on) {
    if (placement.slot.dynamic) return { pose: fromMatrix4(local), seat: { on: placement.on.id } };
    return { pose: fromMatrix4(slotPose(placement.slot.affineMatrix).invert().multiply(local)), seat: { slot: placement.slot.id } };
  }
  // Staged on a carrier's top: no spot is made there before Save, it sits relative to the carrier.
  if (placement.on) return { pose: fromMatrix4(local), seat: { on: placement.on.id } };
  return { pose: fromMatrix4(local), seat: {} };
};

/** The smallest side a box is resized to: a millimeter. */
const MIN_RESIZE = 0.001;

/** A box's footprint stretched by `scale` (the scale gizmo's), to the millimeter. */
export const resized = (footprint: unknown, scale: { x: number; y: number; z: number }): [number, number, number] => {
  const factors = [scale.x, scale.y, scale.z];
  return boxOf(footprint).map((side, axis) => Math.max(MIN_RESIZE, Math.round(side * Math.abs(factors[axis]!) * 1000) / 1000)) as [number, number, number];
};

/** The box an agent of `extent` takes in the room, standing at `pose` (its base centre). */
export const agentBox = (extent: unknown, pose: Matrix4): Box3 => {
  const [width, height, depth] = boxOf(extent);
  return new Box3(new Vector3(-width / 2, 0, -depth / 2), new Vector3(width / 2, height, depth / 2)).applyMatrix4(pose);
};

/** What the view opens on in a room where nothing stands. */
const EMPTY_ROOM = () => new Box3(new Vector3(-1.5, 0, -1.5), new Vector3(1.5, 1, 1.5));

/** The box around everything standing in a room (`world`: their poses by agent), known before any model loads. */
export const roomBox = (placements: readonly { agent: { id: string; extent?: unknown } }[], world: ReadonlyMap<string, Matrix4>): Box3 => {
  const box = new Box3();
  for (const { agent } of placements) {
    const pose = world.get(agent.id);
    if (pose) box.union(agentBox(agent.extent, pose));
  }
  return box.isEmpty() ? EMPTY_ROOM() : box;
};
