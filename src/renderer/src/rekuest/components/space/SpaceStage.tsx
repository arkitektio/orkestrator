import { NAVIGATE_BUTTONS_3D } from "@/core/data/scene/camera/navigateButtons";
import { createWebGPURendererFactory } from "@/core/data/scene/gpu/createWebGPURenderer";
import { useDropTarget } from "@/core/dnd/react";
import { RekuestAgent } from "@/core/linkers";
import { fromMatrix4 } from "@/core/model/affine";
import { reportErrorAs, toast } from "@/core/notify";
import { acceptsSmartDrag, resolveSmartDrop } from "@/core/smart/dragPayload";
import { useKeepTabLive } from "@/core/tabs/keepLive";
import { useTabVisible } from "@/core/tabs/TabVisibilityContext";
import { Button } from "@/core/ui/button";
import { Input } from "@/core/ui/input";
import { Kbd } from "@/core/ui/kbd";
import { isSceneNavigationTarget, isTypingTarget } from "@/core/dnd/keyboardTarget";
import { cn } from "@/core/util/utils";
import { useThemeColour } from "@arkitektio/bsx/renderer/bloks/scene/colour";
import { Html, OrbitControls, TransformControls } from "@react-three/drei";
import { Canvas, type ThreeEvent, createPortal, useThree } from "@react-three/fiber";
import { ArrowDownToLine, Box, Check, ExternalLink, FileBox, Grid2x2, MapPin, Move3d, RotateCcw, RotateCw, Scaling, Unlink, X } from "lucide-react";
import * as React from "react";
import * as THREE from "three";
import { type SpaceFragment, type SpacePlacementFragment, useUpdateThingMutation } from "../../api/graphql";
import { type CarrierMark, type Landing, type StageHandle, landing, settle } from "./landing";
import {
  type Carrier,
  type Seat,
  boxOf,
  carriedBy,
  isAffine,
  isResting,
  localPose,
  metersOf,
  resized,
  seatAt,
  seatFromLocal,
  spread,
  turned,
  worldPoses,
  yawOf,
} from "./stageMath";
import { TaughtRoutes } from "./TaughtRoutes";
import { useRoomPlacing, whereaboutsOf } from "./useRoomPlacing";
import { SlotMark } from "./SlotMark";
import { useThingModel } from "./useThingModel";
import { AgentBlok, BlokStageScope, FitToExtent } from "./AgentLook";

/**
 * A room as a stage: what is positioned in it stands where it was left, each agent drawn by
 * its default scene blok (a thing's uploaded model is one) fitted into its extent, else as the
 * box of its extent (a surface is a thing too). Its origin is the base centre of the box.
 *
 * Everything rests by gravity: on the floor, or on the thing under it, sitting in one of its
 * slots. A thing with dynamic slots (a bench, a box) takes things anywhere on its top, each
 * making a slot there; a thing with fixed slots (a rack) takes them in its nearest free slot
 * that fits. What sits on a thing is drawn inside it, so it moves with it. Select a thing,
 * then drag it to put it down elsewhere; turn it from its card. Detached, it floats where it is put, moved
 * and turned by the gizmo, until it is attached again (it falls onto what is under it).
 * Every move is kept for everyone.
 */

/** The stage's renderer: three's WebGPU renderer, WebGL2 where there is none (as the blok scenes). */
const roomRenderer = createWebGPURendererFactory({ label: "room", allowWebGLFallback: true, antialias: true });

type Placement = SpacePlacementFragment;
/** What an armed thing is being done to: put elsewhere, turned, or resized. */
type Tool = "move" | "turn" | "resize";

/** A click, not the end of a drag that moved the view or the thing. */
const CLICK_SLOP_PX = 4;
/** How far an arrow key nudges a thing in Move, and with Shift. */
const NUDGE = 0.01;
const NUDGE_BIG = 0.1;
/** How far one press of a turn button turns a resting thing. */
const TURN_STEP = 15;
/** Where "Show slots" is kept between visits. */
const SHOW_SLOTS_KEY = "rekuest.stage.showSlots";
/** How deep the stage draws things on things, as the server lets them sit. */
const MAX_DEPTH = 16;

/** What a placement's meshes take, for a drop: anywhere on top, or in its slots. */
const carriesOf = (placement: Placement): CarrierMark["carries"] => {
  if (placement.agent.thing?.dynamicSlots) return "dynamic";
  return placement.agent.slots.some((slot) => !slot.dynamic && isAffine(slot.affineMatrix)) ? "fixed" : undefined;
};

/** Hands the canvas's camera and scene out, for a drop that lands outside the canvas's own events. */
const StageBridge = ({ handle }: { handle: React.MutableRefObject<StageHandle | null> }) => {
  const camera = useThree((state) => state.camera);
  const scene = useThree((state) => state.scene);
  const gl = useThree((state) => state.gl);
  React.useEffect(() => {
    handle.current = { camera, scene, canvas: gl.domElement };
    return () => {
      handle.current = null;
    };
  }, [camera, scene, gl, handle]);
  return null;
};

/** 10 cm cells in 1 m sections over 20 m: plain lines, which draw on WebGPU and WebGL alike. */
const RoomGrid = () => {
  const grids = React.useMemo(() => {
    const cells = new THREE.GridHelper(20, 200, "#8b8b8b", "#8b8b8b");
    const sections = new THREE.GridHelper(20, 20, "#6b6b6b", "#6b6b6b");
    for (const [grid, opacity] of [
      [cells, 0.25],
      [sections, 0.7],
    ] as const) {
      const material = grid.material as THREE.LineBasicMaterial;
      material.transparent = true;
      material.opacity = opacity;
      material.depthWrite = false;
    }
    return [cells, sections];
  }, []);
  React.useEffect(() => () => grids.forEach((grid) => grid.dispose()), [grids]);
  return (
    <>
      {grids.map((grid) => (
        <primitive key={grid.uuid} object={grid} raycast={() => null} />
      ))}
    </>
  );
};

/** Where an agent (of a footprint) is kept when let go on `hit`, turned by `turn`: a seat, or why there is none. */
type SeatFor = (agent: string, footprint: unknown, hit: Landing, turn: THREE.Quaternion, claimed?: ReadonlySet<string>) => Seat | string;

type StageCallbacks = {
  armed: string | null;
  tool: Tool | null;
  target: string | null;
  /** Every slot of every placed agent drawn, named and marked taken or free ("Show slots"). */
  showSlots: boolean;
  /** Something is being dragged (a thing picked up, or a drop from the sidebar): carriers show where it could go. */
  dragging: boolean;
  isFree: (placement: Placement) => boolean;
  onArm: (placement: Placement, event: ThreeEvent<MouseEvent>) => void;
  onGrab: (placement: Placement, group: THREE.Group, event: ThreeEvent<PointerEvent>) => void;
  onPosed: (placement: Placement, local: THREE.Matrix4) => void;
  onResized: (placement: Placement, scale: THREE.Vector3) => Promise<boolean>;
};

/** Whether a placement's size can be changed on the stage: a thing drawn as its box (a model has the size it was made with). */
/** A thing drawn as its box: one with a model or a scene blok is fitted into its extent instead. */
const resizable = (placement: Placement) => !!placement.agent.thing && !placement.agent.thing.model && !placement.agent.defaultBlok;

/** A gizmo at the scene's root: the stage's groups nest in what carries them, a gizmo must not. */
const RootGizmo = (props: React.ComponentProps<typeof TransformControls>) => {
  const scene = useThree((state) => state.scene);
  return createPortal(<TransformControls size={0.7} {...props} />, scene);
};

/**
 * One placement on the stage, posed in what carries it: its body (a carrier others land on
 * when it takes things), its name, its fixed slots and what sits on it. Double-clicked it is
 * armed: then, by the tool chosen, it is dragged elsewhere, turned or resized with a gizmo.
 */
const StagedPlacement = ({
  placement,
  childrenOf,
  depth,
  stage,
}: {
  placement: Placement;
  childrenOf: ReadonlyMap<string, readonly Placement[]>;
  depth: number;
  stage: StageCallbacks;
}) => {
  const armed = stage.armed === placement.id;
  const tool = armed ? stage.tool : null;
  const free = stage.isFree(placement);
  const poseKey = JSON.stringify([placement.affineMatrix, placement.slot?.affineMatrix]);
  // Keyed by value: a room re-read around the same pose moves nothing.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const matrix = React.useMemo(() => localPose(placement) ?? new THREE.Matrix4(), [poseKey]);
  const [group, setGroup] = React.useState<THREE.Group | null>(null);
  const [body, setBody] = React.useState<THREE.Mesh | null>(null);
  const gizmoHeld = React.useRef(false);
  React.useLayoutEffect(() => {
    // While the gizmo holds the group it is the gizmo's; the save on release brings the pose back.
    if (!group || gizmoHeld.current) return;
    matrix.decompose(group.position, group.quaternion, group.scale);
  }, [group, matrix]);

  const thing = placement.agent.thing;
  const [width, height, depthSide] = boxOf(placement.agent.extent);
  // A new size is drawn by the box itself: the resize gizmo's stretch is let go.
  React.useLayoutEffect(() => {
    body?.scale.set(1, 1, 1);
  }, [body, width, height, depthSide]);
  const carries = carriesOf(placement);
  const surface = thing?.label === "surface";
  const colour = useThemeColour(armed ? "primary" : surface ? "muted-foreground" : "chart-2");
  const edges = React.useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(width, height, depthSide)), [width, height, depthSide]);
  React.useEffect(() => () => edges.dispose(), [edges]);
  const blok = placement.agent.defaultBlok?.id;
  // A model that is no stored file has no blok: it is still drawn, fitted the same way.
  const model = useThingModel(blok ? null : thing?.model);
  const mark = React.useMemo<CarrierMark>(() => ({ agent: placement.agent.id, carries }), [placement.agent.id, carries]);
  // Its look's meshes are what a drop lands on, as the box is.
  const marked = React.useCallback(
    (meshes: readonly THREE.Mesh[]) => meshes.forEach((mesh) => (mesh.userData = { ...mesh.userData, ...mark })),
    [mark],
  );
  const looks = !!blok || !!model;

  const doubleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    stage.onArm(placement, event);
  };
  const press = (event: ThreeEvent<PointerEvent>) => {
    // Only an armed thing, set to move, is picked up: a press on any other turns the view, as
    // on the floor. A free one moves by its gizmo; the other buttons always move the view.
    if (event.button !== 0 || !group || !armed) return;
    event.stopPropagation();
    if (tool !== "move" || free) return;
    stage.onGrab(placement, group, event);
  };
  const posed = () => {
    gizmoHeld.current = false;
    if (!group) return;
    group.updateMatrix();
    // A click on the gizmo that moved nothing has nothing to keep.
    if (group.matrix.equals(matrix)) return;
    stage.onPosed(placement, group.matrix.clone());
  };
  const stretched = () => {
    if (!body || body.scale.equals(new THREE.Vector3(1, 1, 1))) return;
    void stage.onResized(placement, body.scale.clone()).then((kept) => {
      if (!kept) body.scale.set(1, 1, 1);
    });
  };
  const box = (
    <mesh ref={setBody} position={[0, height / 2, 0]} onDoubleClick={doubleClick} onPointerDown={press} userData={mark}>
      <boxGeometry args={[width, height, depthSide]} />
      <meshStandardMaterial color={colour} transparent={surface || free} opacity={free ? 0.7 : surface ? 0.85 : 1} />
      {/* A box's edges stretch with it while it is resized. */}
      <lineSegments geometry={edges} raycast={() => null}>
        <lineBasicMaterial color={colour} />
      </lineSegments>
    </mesh>
  );

  // With "Show slots" every slot it has (an app's, a person's, a thing's, the spots made on a
  // bench); otherwise a carrier's fixed slots, only while something is dragged toward them.
  const shownSlots = stage.showSlots
    ? placement.agent.slots.filter((slot) => isAffine(slot.affineMatrix))
    : stage.dragging && carries === "fixed"
      ? placement.agent.slots.filter((slot) => !slot.dynamic && isAffine(slot.affineMatrix))
      : [];
  const onIt = depth < MAX_DEPTH ? (childrenOf.get(placement.agent.id) ?? []) : [];

  return (
    <>
      <group ref={setGroup} name={`placement:${placement.id}`}>
        {looks ? (
          <group onDoubleClick={doubleClick} onPointerDown={press}>
            {/* Its box stands in until its look has loaded (or when its model cannot be had). */}
            <FitToExtent extent={placement.agent.extent} onFitted={marked} fallback={box}>
              {blok ? <AgentBlok id={blok} /> : model ? <primitive object={model} /> : null}
            </FitToExtent>
          </group>
        ) : (
          box
        )}
        {/* A look shows its box's outline only while armed. */}
        {looks && armed && (
          <lineSegments geometry={edges} position={[0, height / 2, 0]} raycast={() => null}>
            <lineBasicMaterial color={colour} />
          </lineSegments>
        )}
        {shownSlots.map((slot) => (
          <SlotMark
            key={slot.id}
            slot={slot}
            target={stage.target === slot.id}
            label={stage.showSlots ? slot.name : undefined}
            taken={slot.placements.length > 0 || !!slot.fill}
          />
        ))}
        <Html position={[0, height, 0]} center zIndexRange={[10, 0]} style={{ pointerEvents: "none" }}>
          <span
            className={cn(
              "-translate-y-3 whitespace-nowrap rounded bg-background/80 px-1.5 py-0.5 text-[0.7rem] shadow-sm backdrop-blur",
              armed ? "font-medium text-foreground" : "text-muted-foreground",
            )}
          >
            {placement.agent.name}
          </span>
        </Html>
        {onIt.map((child) => (
          <StagedPlacement key={child.id} placement={child} childrenOf={childrenOf} depth={depth + 1} stage={stage} />
        ))}
      </group>
      {group && tool === "move" && free && <RootGizmo object={group} mode="translate" onMouseDown={() => (gizmoHeld.current = true)} onMouseUp={posed} />}
      {/* Resting, it turns only about up (it stays on what it rests on); free, every way. */}
      {group && tool === "turn" && (
        <RootGizmo object={group} mode="rotate" showX={free} showZ={free} onMouseDown={() => (gizmoHeld.current = true)} onMouseUp={posed} />
      )}
      {body && tool === "resize" && resizable(placement) && <RootGizmo object={body} mode="scale" space="local" onMouseUp={stretched} />}
    </>
  );
};

/**
 * Picking a resting thing up with the pointer: while held it hangs where it would land (on
 * the floor, on a top, in the slot it would take), the view does not turn; let go, it is
 * kept there. What it carries comes along; it never lands on itself or on those.
 */
const useGrab = ({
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
        // Not moved: a click, which selects it.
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

/** The placements, nested in what carries them, and the pointer that picks them up: what is inside the canvas. */
const StagedRoom = ({
  roots,
  childrenOf,
  callbacks,
  grab,
}: {
  roots: readonly Placement[];
  childrenOf: ReadonlyMap<string, readonly Placement[]>;
  callbacks: Omit<StageCallbacks, "onGrab">;
  grab: Parameters<typeof useGrab>[0];
}) => {
  const onGrab = useGrab(grab);
  const stage = React.useMemo<StageCallbacks>(() => ({ ...callbacks, onGrab }), [callbacks, onGrab]);
  return (
    <>
      {roots.map((placement) => (
        <StagedPlacement key={placement.id} placement={placement} childrenOf={childrenOf} depth={0} stage={stage} />
      ))}
    </>
  );
};

export const SpaceStage = ({
  space,
  room,
  onAddSurface,
  onAddModel,
  onAddAgent,
}: {
  space: SpaceFragment;
  room: string;
  onAddSurface: () => void;
  onAddModel: () => void;
  onAddAgent: () => void;
}) => {
  useKeepTabLive();
  const visible = useTabVisible();
  const stage = React.useRef<StageHandle | null>(null);
  const box = React.useRef<HTMLDivElement | null>(null);
  // The thing double-clicked: what is done to it (null: the menu is open, at `menu`).
  const [armed, setArmed] = React.useState<{ id: string; tool: Tool | null; menu: { x: number; y: number } | null } | null>(null);
  // Detached by hand this visit: floating, even where it stands on the floor.
  const [detached, setDetached] = React.useState<ReadonlySet<string>>(new Set());
  const [target, setTarget] = React.useState<string | null>(null);
  // While a thing is held: why it could not be put down where it hangs (null: it can).
  const [held, setHeld] = React.useState<string | null | undefined>(undefined);
  // "Show slots": every slot in the room drawn and named. Kept between visits.
  const [showSlots, setShowSlots] = React.useState(() => localStorage.getItem(SHOW_SLOTS_KEY) === "1");
  const toggleSlots = React.useCallback(() => {
    setShowSlots((shown) => {
      localStorage.setItem(SHOW_SLOTS_KEY, shown ? "0" : "1");
      return !shown;
    });
  }, []);
  const placing = useRoomPlacing(space.id, room);
  const { takeOut } = placing;
  // Every hand save, so the end of an arming knows where the thing was left, even before the room is read again.
  const pendingSaves = React.useRef(new Set<Promise<unknown>>());
  const lastSaved = React.useRef(new Map<string, SpacePlacementFragment>());
  const takenOut = React.useRef(new Set<string>());
  const placeNow = placing.place;
  const place = React.useCallback(
    (...args: Parameters<typeof placeNow>) => {
      const saving = placeNow(...args).then((saved) => {
        if (saved) lastSaved.current.set(saved.agent.id, saved);
        return saved;
      });
      pendingSaves.current.add(saving);
      void saving.finally(() => pendingSaves.current.delete(saving)).catch(() => undefined);
      return saving;
    },
    [placeNow],
  );
  const recordRef = React.useRef(placing.record);
  recordRef.current = placing.record;
  const placementsRef = React.useRef(space.placements);
  placementsRef.current = space.placements;
  const [updateThing] = useUpdateThingMutation();

  // On the stage: what has a position. What sits on a thing in the room is drawn inside it.
  const staged = React.useMemo(() => space.placements.filter((placement) => localPose(placement) !== null), [space.placements]);
  const world = React.useMemo(() => worldPoses(staged), [staged]);
  const { roots, childrenOf } = React.useMemo(() => {
    const here = new Set(staged.map((placement) => placement.agent.id));
    const nested = new Map<string, Placement[]>();
    const top: Placement[] = [];
    for (const placement of staged) {
      const carrier = placement.on?.id;
      if (carrier && here.has(carrier) && carrier !== placement.agent.id) nested.set(carrier, [...(nested.get(carrier) ?? []), placement]);
      else top.push(placement);
    }
    return { roots: top, childrenOf: nested };
  }, [staged]);
  const carriers = React.useMemo(() => {
    const found = new Map<string, Carrier>();
    for (const placement of staged) {
      const carries = carriesOf(placement);
      const pose = world.get(placement.agent.id);
      if (!carries || !pose) continue;
      found.set(placement.agent.id, { id: placement.agent.id, name: placement.agent.name, world: pose, dynamic: carries === "dynamic", slots: placement.agent.slots });
    }
    return found;
  }, [staged, world]);
  const chosen = armed ? (staged.find((placement) => placement.id === armed.id) ?? null) : null;
  const disarm = React.useCallback(() => setArmed(null), []);
  // One arming, one move in the thing's history: when it ends (Done, Escape, another thing
  // armed, the page left) and the thing was left somewhere else, a `place` task records it.
  const armedId = armed?.id ?? null;
  React.useEffect(() => {
    if (!armedId) return;
    const before = placementsRef.current.find((placement) => placement.id === armedId);
    if (!before) return;
    const agent = before.agent.id;
    const from = whereaboutsOf(before);
    lastSaved.current.delete(agent);
    takenOut.current.delete(agent);
    return () => {
      void Promise.allSettled([...pendingSaves.current]).then(() => {
        if (takenOut.current.has(agent)) return;
        const now = lastSaved.current.get(agent) ?? placementsRef.current.find((placement) => placement.agent.id === agent);
        if (!now || whereaboutsOf(now) === from) return;
        return recordRef.current(now).catch(reportErrorAs(`Couldn't keep ${before.agent.name}'s move in its history`));
      });
    };
  }, [armedId]);
  const choose = (tool: Tool) => setArmed((current) => (current ? { ...current, tool, menu: null } : current));
  // The armed thing's keys (see `onKey` below): read through a ref, so the listener is added once per arming.
  const onKeyRef = React.useRef<(event: KeyboardEvent) => void>(() => undefined);
  React.useEffect(() => {
    if (!armed) return;
    const key = (event: KeyboardEvent) => onKeyRef.current(event);
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [armed]);
  const isFree = React.useCallback((placement: Placement) => !placement.on && (detached.has(placement.agent.id) || !isResting(placement)), [detached]);

  const seatFor = React.useCallback<SeatFor>(
    (agent, footprint, hit, turn, claimed) =>
      seatAt({ point: hit.point, turn, agent, footprint, carrier: hit.carrier ? (carriers.get(hit.carrier) ?? null) : null, claimed }),
    [carriers],
  );
  const undetach = React.useCallback((agent: string) => {
    setDetached((current) => {
      if (!current.has(agent)) return current;
      const next = new Set(current);
      next.delete(agent);
      return next;
    });
  }, []);
  const onSeat = React.useCallback(
    async (placement: Placement, seat: Seat) => {
      await place(placement.agent.id, seat.pose, placement.role, { on: seat.on, slot: seat.slot });
      undetach(placement.agent.id);
    },
    [place, undetach],
  );

  /** Resize a thing's box: its footprint, kept for everyone. */
  const resize = React.useCallback(
    async (placement: Placement, footprint: [number, number, number]) => {
      try {
        await updateThing({ variables: { input: { agent: placement.agent.id, extent: footprint } } });
        return true;
      } catch (error) {
        reportErrorAs(`Couldn't resize ${placement.agent.name}`)(error);
        return false;
      }
    },
    [updateThing],
  );

  const { ref: drop, isOver } = useDropTarget({
    accepts: acceptsSmartDrag,
    onDrop: (payload, point) => {
      const agents = (resolveSmartDrop(payload)?.partners ?? []).filter((structure) => structure.identifier === "@rekuest/agent");
      if (agents.length === 0) {
        toast.error("Only things and apps can be placed in a space");
        return;
      }
      if (!stage.current) return;
      const exclude = new Set(agents.flatMap((agent) => [...carriedBy(staged, agent.id)]));
      const hit = landing(stage.current, point, exclude);
      const claimed = new Set<string>();
      agents.forEach((agent, index) => {
        const here = space.placements.find((placement) => placement.agent.id === agent.id);
        // A thing from elsewhere: its size is checked by the server, as it is not known here.
        const at = { ...hit, point: new THREE.Vector3().copy(spread(hit.point, index)) };
        const seat = seatFor(agent.id, here?.agent.extent, at, yawOf(world.get(agent.id)), claimed);
        if (typeof seat === "string") {
          toast.error(`${agent.label ?? "It"}: ${seat}`);
          return;
        }
        if (seat.slot) claimed.add(seat.slot);
        // A drop from the sidebar is a hand move of its own: kept in the thing's history at once.
        void place(agent.id, seat.pose, here?.role, { on: seat.on, slot: seat.slot })
          .then((saved) => {
            undetach(agent.id);
            return saved ? placing.record(saved) : undefined;
          })
          .catch(reportErrorAs(`Couldn't place ${agent.label ?? "it"} here`));
      });
    },
  });

  const callbacks = React.useMemo<Omit<StageCallbacks, "onGrab">>(
    () => ({
      armed: armed?.id ?? null,
      tool: armed?.tool ?? null,
      target,
      showSlots,
      dragging: held !== undefined || isOver,
      isFree,
      onArm: (placement, event) => {
        const rect = box.current?.getBoundingClientRect();
        const menu = rect ? { x: event.nativeEvent.clientX - rect.left, y: event.nativeEvent.clientY - rect.top } : { x: 16, y: 56 };
        setArmed({ id: placement.id, tool: null, menu });
      },
      onPosed: (placement, local) => {
        const kept = seatFromLocal(placement, local);
        void place(placement.agent.id, kept.pose, placement.role, kept.seat).catch(reportErrorAs(`Couldn't move ${placement.agent.name}`));
      },
      onResized: (placement, scale) => resize(placement, resized(placement.agent.extent, scale)),
    }),
    [armed, held, isFree, isOver, place, resize, showSlots, target],
  );


  // One save at a time from the keys and step buttons: a held key does not queue a save per repeat.
  const saving = React.useRef(false);
  const once = (save: () => Promise<unknown>) => {
    if (saving.current) return;
    saving.current = true;
    void save().finally(() => {
      saving.current = false;
    });
  };

  /** Turn a thing where it sits, about its up axis. */
  const turn = (placement: Placement, degrees: number) => {
    const local = localPose(placement);
    if (!local) return;
    const kept = seatFromLocal(placement, local);
    once(() => place(placement.agent.id, turned(kept.pose, degrees), placement.role, kept.seat).catch(reportErrorAs(`Couldn't turn ${placement.agent.name}`)));
  };
  /** Detach: it floats where it is, in the room, for the gizmo. */
  const detach = (placement: Placement) => {
    const pose = world.get(placement.agent.id);
    if (!pose) return;
    setDetached((current) => new Set(current).add(placement.agent.id));
    if (!placement.on) return;
    void place(placement.agent.id, fromMatrix4(pose), placement.role).catch(reportErrorAs(`Couldn't detach ${placement.agent.name}`));
  };
  /** Attach: it falls straight down onto what is under it (or the floor), and rests there. */
  const attach = (placement: Placement) => {
    const pose = world.get(placement.agent.id);
    if (!pose || !stage.current) return;
    const base = new THREE.Vector3().setFromMatrixPosition(pose);
    const hit = settle(stage.current.scene, base, carriedBy(staged, placement.agent.id));
    const seat = seatFor(placement.agent.id, placement.agent.extent, hit, yawOf(pose));
    if (typeof seat === "string") {
      toast.error(seat);
      return;
    }
    void onSeat(placement, seat).catch(reportErrorAs(`Couldn't attach ${placement.agent.name}`));
  };

  /** Move a thing by `step` meters toward where the view looks (`forward`) or to its right, keeping how it sits. */
  const nudge = (placement: Placement, forward: number, right: number) => {
    const pose = world.get(placement.agent.id);
    const camera = stage.current?.camera;
    if (!pose || !camera) return;
    const ahead = camera.getWorldDirection(new THREE.Vector3()).setY(0);
    if (ahead.lengthSq() < 1e-9) ahead.set(0, 0, -1);
    ahead.normalize();
    const side = new THREE.Vector3().crossVectors(ahead, new THREE.Vector3(0, 1, 0));
    const delta = ahead.multiplyScalar(forward).add(side.multiplyScalar(right));
    const moved = new THREE.Matrix4().makeTranslation(delta.x, 0, delta.z).multiply(pose);
    const carrier = placement.on ? (world.get(placement.on.id) ?? null) : null;
    const kept = seatFromLocal(placement, carrier ? carrier.clone().invert().multiply(moved) : moved);
    once(() => place(placement.agent.id, kept.pose, placement.role, kept.seat).catch(reportErrorAs(`Couldn't move ${placement.agent.name}`)));
  };

  /**
   * Keys while a thing is armed: M move, R turn, S resize, D detach or attach, Escape done.
   * In Move the arrows nudge it (1 cm, 10 cm with Shift) along the view; in Turn ← → turn it
   * (15°, 90° with Shift); in Resize ↑ ↓ grow or shrink its box (5%, 25% with Shift). Typing
   * in a field, or with Ctrl/⌘/Alt held, they are left alone.
   */
  onKeyRef.current = (event: KeyboardEvent) => {
    // L shows or hides the slots, armed or not.
    if (event.key.toLowerCase() === "l" && !event.ctrlKey && !event.metaKey && !event.altKey && !event.repeat && !isTypingTarget(event.target as HTMLElement | null)) {
      event.preventDefault();
      toggleSlots();
      return;
    }
    if (!chosen || !armed) return;
    if (event.key === "Escape") {
      disarm();
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key.startsWith("Arrow")) {
      // Arrows belong to the stage when nothing is focused, or one of its own buttons is.
      const target = event.target as HTMLElement | null;
      if (!isSceneNavigationTarget(target) && (isTypingTarget(target) || !box.current?.contains(target))) return;
      const sign = event.key === "ArrowUp" || event.key === "ArrowRight" ? 1 : -1;
      if (armed.tool === "move") {
        event.preventDefault();
        const step = event.shiftKey ? NUDGE_BIG : NUDGE;
        if (event.key === "ArrowUp" || event.key === "ArrowDown") nudge(chosen, sign * step, 0);
        else nudge(chosen, 0, sign * step);
      } else if (armed.tool === "turn" && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
        event.preventDefault();
        turn(chosen, -sign * (event.shiftKey ? 90 : TURN_STEP));
      } else if (armed.tool === "resize" && resizable(chosen) && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
        event.preventDefault();
        const factor = 1 + sign * (event.shiftKey ? 0.25 : 0.05);
        const footprint = resized(chosen.agent.extent, { x: factor, y: factor, z: factor });
        once(() => resize(chosen, footprint));
      }
      return;
    }
    if (isTypingTarget(event.target as HTMLElement | null) || event.repeat) return;
    const letter = event.key.toLowerCase();
    if (letter === "m") choose("move");
    else if (letter === "r") choose("turn");
    else if (letter === "s" && resizable(chosen)) choose("resize");
    else if (letter === "d") {
      if (isFree(chosen)) attach(chosen);
      else detach(chosen);
      choose("move");
    } else return;
    event.preventDefault();
  };

  const chosenFree = chosen ? isFree(chosen) : false;
  const where = chosen?.on ? `on ${chosen.on.name}${chosen.slot && !chosen.slot.dynamic ? `, in ${chosen.slot.name}` : ""}` : chosenFree ? "detached" : "on the floor";
  const hint: Record<Tool, string> = {
    move: chosenFree ? "Drag the arrows, or nudge it with the arrow keys" : "Drag it onto another spot, another thing or the floor, or nudge it with the arrow keys",
    turn: chosenFree ? "Drag the rings, or turn it with ← →" : "Drag the ring, or turn it with ← →",
    resize: "Drag the handles, type its size, or grow and shrink it with ↑ ↓",
  };

  return (
    <div
      ref={(element) => {
        box.current = element;
        drop(element);
      }}
      className={cn("relative h-full min-h-[28rem] w-full overflow-hidden", isOver && "ring-2 ring-inset ring-primary")}
    >
      <Canvas
        frameloop={visible ? "always" : "never"}
        className="absolute! inset-0"
        gl={roomRenderer}
        camera={{ position: [4, 3, 4], fov: 40, near: 0.01, far: 200 }}
        // A click beside it closes an open menu; a thing set to a tool stays armed until Done or Escape.
        onPointerMissed={() => setArmed((current) => (current && !current.tool ? null : current))}
      >
        <StageBridge handle={stage} />
        <ambientLight intensity={0.8} />
        <directionalLight position={[3, 6, 4]} intensity={1.5} />
        <directionalLight position={[-4, 3, -2]} intensity={0.5} />
        <RoomGrid />
        <OrbitControls makeDefault enableDamping mouseButtons={NAVIGATE_BUTTONS_3D} />
        <BlokStageScope>
          <StagedRoom roots={roots} childrenOf={childrenOf} callbacks={callbacks} grab={{ stage, placements: staged, seatFor, onSeat, setTarget, setHeld }} />
        </BlokStageScope>
        <TaughtRoutes space={space.id} world={world} />
      </Canvas>

      <div className="absolute left-3 top-3 flex items-center gap-2">
        <Button size="sm" variant="outline" className="h-8 bg-background/90" onClick={onAddSurface}>
          <Box className="size-4" />
          Add box
        </Button>
        <Button size="sm" variant="outline" className="h-8 bg-background/90" onClick={onAddModel}>
          <FileBox className="size-4" />
          Add from model
        </Button>
        <Button size="sm" variant="outline" className="h-8 bg-background/90" title="Put a thing, a person or an app of the lab in this room" onClick={onAddAgent}>
          <MapPin className="size-4" />
          Add agent
        </Button>
        <Button
          size="sm"
          variant={showSlots ? "secondary" : "outline"}
          className={cn("h-8", !showSlots && "bg-background/90")}
          aria-pressed={showSlots}
          title="Show every slot in the room: of things, apps and people (L)"
          onClick={toggleSlots}
        >
          <Grid2x2 className="size-4" />
          {showSlots ? "Hide slots" : "Show slots"}
          <Kbd>L</Kbd>
        </Button>
      </div>

      {held !== undefined && (
        <p
          className={cn(
            "pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 rounded bg-background/90 px-2 py-1 text-xs shadow-sm",
            held ? "text-destructive" : "text-muted-foreground",
          )}
        >
          {held ?? "Let go to put it down here"}
        </p>
      )}

      {staged.length === 0 ? (
        <p className="pointer-events-none absolute inset-x-0 bottom-6 text-center text-sm text-muted-foreground">
          Drag a thing here from the sidebar or the Things page, add a box, or add an agent.
        </p>
      ) : (
        !chosen && <p className="pointer-events-none absolute bottom-3 left-3 text-xs text-muted-foreground">Double-click a thing to move, turn or resize it.</p>
      )}

      {chosen && armed?.menu && (
        <div
          role="menu"
          className="absolute z-10 flex w-48 flex-col rounded-md border bg-popover p-1 text-sm text-popover-foreground shadow-md"
          style={{ left: Math.min(armed.menu.x, (box.current?.clientWidth ?? 400) - 200), top: Math.min(armed.menu.y, (box.current?.clientHeight ?? 400) - 260) }}
        >
          <p className="truncate px-2 py-1 text-xs font-medium text-muted-foreground">{chosen.agent.name}</p>
          <MenuItem icon={Move3d} shortcut="M" onClick={() => choose("move")}>
            Move
          </MenuItem>
          <MenuItem icon={RotateCw} shortcut="R" onClick={() => choose("turn")}>
            Turn
          </MenuItem>
          {resizable(chosen) && (
            <MenuItem icon={Scaling} shortcut="S" onClick={() => choose("resize")}>
              Resize
            </MenuItem>
          )}
          {chosenFree ? (
            <MenuItem
              icon={ArrowDownToLine}
              shortcut="D"
              onClick={() => {
                attach(chosen);
                choose("move");
              }}
            >
              Attach
            </MenuItem>
          ) : (
            <MenuItem
              icon={Unlink}
              shortcut="D"
              onClick={() => {
                detach(chosen);
                choose("move");
              }}
            >
              Detach
            </MenuItem>
          )}
          <RekuestAgent.DetailLink object={chosen.agent} className="flex items-center gap-2 rounded-sm px-2 py-1.5 hover:bg-accent">
            <ExternalLink className="size-4 text-muted-foreground" />
            Open its page
          </RekuestAgent.DetailLink>
          <MenuItem
            icon={X}
            onClick={() => {
              takenOut.current.add(chosen.agent.id);
              disarm();
              undetach(chosen.agent.id);
              void takeOut(chosen.agent.id).catch(reportErrorAs(`Couldn't take ${chosen.agent.name} out`));
            }}
          >
            Take out
          </MenuItem>
        </div>
      )}

      {chosen && armed?.tool && (
        <div className="absolute bottom-3 left-3 flex flex-wrap items-center gap-2 rounded-md border bg-background/95 px-3 py-2 text-sm shadow-sm backdrop-blur">
          <span className="font-medium">{chosen.agent.name}</span>
          <span className="text-xs text-muted-foreground">
            {where} · {hint[armed.tool]}
          </span>
          {armed.tool === "turn" && !chosenFree && (
            <>
              <Button size="icon" variant="ghost" className="size-7" title={`Turn it ${TURN_STEP}° left`} onClick={() => turn(chosen, TURN_STEP)}>
                <RotateCcw className="size-4" />
              </Button>
              <Button size="icon" variant="ghost" className="size-7" title={`Turn it ${TURN_STEP}° right`} onClick={() => turn(chosen, -TURN_STEP)}>
                <RotateCw className="size-4" />
              </Button>
            </>
          )}
          {armed.tool === "resize" && <SizeFields key={chosen.agent.id} footprint={chosen.agent.extent} onSize={(footprint) => void resize(chosen, footprint)} />}
          <span className="hidden items-center gap-1 text-xs text-muted-foreground lg:flex" aria-hidden>
            <Kbd>M</Kbd>
            <Kbd>R</Kbd>
            {resizable(chosen) && <Kbd>S</Kbd>}
            <Kbd>D</Kbd>
          </span>
          <Button size="sm" variant="ghost" className="h-7" title="Back to the menu" onClick={() => setArmed({ ...armed, tool: null, menu: { x: 16, y: 56 } })}>
            More
          </Button>
          <Button size="sm" variant="secondary" className="h-7" title="Put it down (Escape)" onClick={disarm}>
            <Check className="size-4" />
            Done
            <Kbd className="ml-1">Esc</Kbd>
          </Button>
        </div>
      )}
    </div>
  );
};

/** One row of the armed thing's menu. */
const MenuItem = ({
  icon: Icon,
  shortcut,
  onClick,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  shortcut?: string;
  onClick: () => void;
  children: React.ReactNode;
}) => (
  <button type="button" role="menuitem" className="flex items-center gap-2 rounded-sm px-2 py-1.5 text-left hover:bg-accent" onClick={onClick}>
    <Icon className="size-4 text-muted-foreground" />
    {children}
    {shortcut && <Kbd className="ml-auto">{shortcut}</Kbd>}
  </button>
);

/** A box's width, depth and height in millimeters, kept when one is changed (Enter, or leaving the field). */
const SizeFields = ({ footprint, onSize }: { footprint: unknown; onSize: (footprint: [number, number, number]) => void }) => {
  const [width, height, depth] = boxOf(footprint);
  const mm = (meters: number) => String(Math.round(meters * 1000));
  const [text, setText] = React.useState({ width: mm(width), depth: mm(depth), height: mm(height) });
  React.useEffect(() => setText({ width: mm(width), depth: mm(depth), height: mm(height) }), [width, height, depth]);
  const keep = () => {
    const sides = { width: metersOf(text.width), depth: metersOf(text.depth), height: metersOf(text.height) };
    if (!sides.width || !sides.depth || !sides.height) return;
    const next: [number, number, number] = [sides.width, sides.height, sides.depth];
    if (next.every((side, axis) => Math.abs(side - [width, height, depth][axis]!) < 0.0005)) return;
    onSize(next);
  };
  return (
    <div className="flex items-center gap-1 text-xs text-muted-foreground">
      {(["width", "depth", "height"] as const).map((side) => (
        <label key={side} className="flex items-center gap-1">
          <span className="sr-only">{side} in millimeters</span>
          <Input
            aria-label={`${side} (mm)`}
            title={`${side[0]!.toUpperCase()}${side.slice(1)} in millimeters`}
            inputMode="numeric"
            className="h-7 w-16 px-1.5 text-xs"
            value={text[side]}
            aria-invalid={metersOf(text[side]) === null}
            onChange={(event) => setText((current) => ({ ...current, [side]: event.target.value }))}
            onBlur={keep}
            onKeyDown={(event) => event.key === "Enter" && keep()}
          />
        </label>
      ))}
      <span>mm</span>
    </div>
  );
};
