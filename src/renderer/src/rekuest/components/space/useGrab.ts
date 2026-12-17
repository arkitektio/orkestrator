import { CLICK_SLOP_PX } from "@/core/data/scene/input/clickSlop";
import { reportErrorAs, toast } from "@/core/notify";
import { type ThreeEvent, useThree } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";
import type { Placement } from "./StagedPlacement";
import { type Landing, type StageHandle, landing } from "./landing";
import { type Seat, carriedBy, yawOf } from "./stageMath";

/** Where an agent (of a footprint) is kept when let go on `hit`, turned by `turn`: a seat, or why there is none. */
export type SeatFor = (agent: string, footprint: unknown, hit: Landing, turn: THREE.Quaternion, claimed?: ReadonlySet<string>) => Seat | string;

/**
 * Picking a resting thing up with the pointer: while held it hangs where it would land (on
 * the floor, on a top, in the slot it would take), the view does not turn; let go, it is
 * kept there. What it carries comes along; it never lands on itself or on those.
 */
export const useGrab = ({
  stage,
  placements,
  seatFor,
  onSeat,
  setTarget,
  setHeld,
}: {
  stage: React.MutableRefObject<StageHandle | null>;
  placements: readonly Placement[];
  seatFor: SeatFor;
  onSeat: (placement: Placement, seat: Seat) => Promise<void>;
  setTarget: (slot: string | null) => void;
  setHeld: (refusal: string | null | undefined) => void;
}) => {
  const controls = useThree((state) => state.controls) as unknown as { enabled: boolean } | null;
  return React.useCallback(
    (placement: Placement, group: THREE.Group, event: ThreeEvent<PointerEvent>) => {
      const start = { x: event.nativeEvent.clientX, y: event.nativeEvent.clientY };
      const exclude = carriedBy(placements, placement.agent.id);
      const before = group.matrix.clone();
      group.updateWorldMatrix(true, false);
      const turn = yawOf(group.matrixWorld);
      const viewTurns = controls?.enabled ?? true;
      if (controls) controls.enabled = false;
      let moved = false;
      let seat: Seat | string | null = null;

      const putBack = () => before.decompose(group.position, group.quaternion, group.scale);
      const move = (pointer: PointerEvent) => {
        if (!stage.current) return;
        if (!moved && Math.hypot(pointer.clientX - start.x, pointer.clientY - start.y) < CLICK_SLOP_PX) return;
        moved = true;
        const hit = landing(stage.current, pointer, exclude);
        seat = seatFor(placement.agent.id, placement.agent.extent, hit, turn);
        const world = typeof seat === "string" ? new THREE.Matrix4().compose(hit.point, turn, new THREE.Vector3(1, 1, 1)) : seat.world;
        const parent = group.parent;
        parent?.updateWorldMatrix(true, false);
        const local = parent ? parent.matrixWorld.clone().invert().multiply(world) : world;
        local.decompose(group.position, group.quaternion, group.scale);
        setTarget(typeof seat === "string" ? null : (seat.slot ?? null));
        setHeld(typeof seat === "string" ? seat : null);
      };
      const end = () => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", end);
        window.removeEventListener("pointercancel", end);
        if (controls) controls.enabled = viewTurns;
        setTarget(null);
        setHeld(undefined);
        // Not moved: a click.
        if (!moved) return;
        if (seat === null || typeof seat === "string") {
          putBack();
          if (typeof seat === "string") toast.error(seat);
          return;
        }
        onSeat(placement, seat).catch((error: unknown) => {
          putBack();
          reportErrorAs(`Couldn't move ${placement.agent.name}`)(error);
        });
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", end);
      window.addEventListener("pointercancel", end);
    },
    [controls, onSeat, placements, seatFor, setHeld, setTarget, stage],
  );
};
