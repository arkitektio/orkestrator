import { createWebGPURendererFactory } from "@/core/data/scene/gpu/createWebGPURenderer";
import { ShortcutsSheet } from "@/core/data/scene/chrome/ShortcutsSheet";
import { useDropTarget } from "@/core/dnd/react";
import { fromMatrix4 } from "@/core/model/affine";
import { reportErrorAs, toast } from "@/core/notify";
import { useTheme } from "@/core/settings/theme/ThemeProvider";
import { acceptsSmartDrag, resolveSmartDrop } from "@/core/smart/dragPayload";
import { useKeepTabLive } from "@/core/tabs/keepLive";
import { useTabVisible } from "@/core/tabs/TabVisibilityContext";
import { cn } from "@/core/util/utils";
import { Canvas } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";
import { AgentKind, type SpaceFragment, type SpacePlacementFragment, useThingsQuery } from "../../api/graphql";
import { BlokStageScope } from "./AgentLook";
import { type DrawnAgents, anchorPose } from "./anchors";
import { SelectionCard, TURN_STEP } from "./SelectionCard";
import { StageBar, StageScaleBar, StageTitle } from "./StageBar";
import { StageCamera } from "./StageCamera";
import { StageMenu, type ThingActions } from "./StageMenu";
import { StageBridge, StageContextMenu } from "./StagePointer";
import { type Placement, type StageCallbacks, StagedPlacement, carriesOf, resizable } from "./StagedPlacement";
import { TaughtRoutes } from "./TaughtRoutes";
import { type StageHandle, landing, settle } from "./landing";
import {
  type Carrier,
  DEFAULT_BOX,
  type Seat,
  carriedBy,
  isResting,
  localPose,
  resized,
  roomBox,
  seatFromLocal,
  seatAt,
  spread,
  turned,
  worldPoses,
  yawOf,
} from "./stageMath";
import { STAGE_SHORTCUTS } from "./stageShortcuts";
import { type Tool, useStageStore, useStageStoreApi } from "./stageStore";
import { matrixOf, useBodies } from "./useBodies";
import { type SeatFor, useGrab } from "./useGrab";
import { useRoomPlacing, whereaboutsOf } from "./useRoomPlacing";
import { type ArrowPress, useStageKeys } from "./useStageKeys";
import { useTakeOut } from "./useTakeOut";

/**
 * A room as a stage: what is positioned in it stands where it was left, each agent drawn by
 * its default scene blok (a thing's uploaded model is one) fitted into its extent, else as the
 * box of its extent (a surface is a thing too). Its origin is the base centre of the box.
 *
 * It looks and moves as a mikro scene does (`mikro/components/scene`), on what both share in
 * `core/data/scene`. Click a thing to select it, then drag it to put it down elsewhere, or turn
 * or resize it from its card; a drag anywhere else pans.
 *
 * Everything rests by gravity: on the floor, or on the thing under it, sitting in one of its
 * slots. A thing with dynamic slots (a bench, a box) takes things anywhere on its top, each
 * making a slot there; a thing with fixed slots (a rack) takes them in its nearest free slot
 * that fits. What sits on a thing is drawn inside it, so it moves with it. Detached, a thing
 * floats where it is put, moved and turned by the gizmo, until it is attached again (it falls
 * onto what is under it). Every move is kept for everyone.
 *
 * What a robot could reach is drawn while it is selected, and for every robot while something
 * is dragged. One that drives is drawn where it says its body is; what is moved here is its frame.
 */

/** The stage's renderer: three's WebGPU renderer, WebGL2 where there is none (as the blok scenes). */
const roomRenderer = createWebGPURendererFactory({ label: "room", allowWebGLFallback: true, antialias: true });

/** How far an arrow key nudges a thing in Move, and with Shift. */
const NUDGE = 0.01;
const NUDGE_BIG = 0.1;

/** 10 cm cells in 1 m sections over 20 m: plain lines, which draw on WebGPU and WebGL alike. */
const RoomGrid = () => {
  const shown = useStageStore((state) => state.showGrid);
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
  if (!shown) return null;
  return (
    <>
      {grids.map((grid) => (
        <primitive key={grid.uuid} object={grid} raycast={() => null} />
      ))}
    </>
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

export const SpaceStage = ({ space, room, onAdd }: { space: SpaceFragment; room: string; onAdd: () => void }) => {
  useKeepTabLive();
  const visible = useTabVisible();
  // As mikro's viewport: a black canvas in the dark theme, see-through in the light one.
  const seeThrough = useTheme().resolvedTheme === "light";
  const stage = React.useRef<StageHandle | null>(null);
  const box = React.useRef<HTMLDivElement | null>(null);
  const store = useStageStoreApi();
  const selected = useStageStore((state) => state.selected);
  const tool = useStageStore((state) => state.tool);
  const showSlots = useStageStore((state) => state.showSlots);
  const shortcuts = useStageStore((state) => state.shortcuts);
  // Detached by hand this visit: floating, even where it stands on the floor.
  const [detached, setDetached] = React.useState<ReadonlySet<string>>(new Set());
  const [target, setTarget] = React.useState<string | null>(null);
  // While a thing is held: why it could not be put down where it hangs (null: it can).
  const [held, setHeld] = React.useState<string | null | undefined>(undefined);
  // The press under way is on a gizmo: the click it ends in selects nothing, and lets nothing go.
  const onGizmo = React.useRef(false);
  const placing = useRoomPlacing(space.id, room);
  const removeFromRoom = useTakeOut(space, room);
  const bodies = useBodies(space.id, visible);
  const [drawn] = React.useState<DrawnAgents>(() => new Map());
  // Every hand save, so the end of a selection knows where the thing was left, even before the room is read again.
  const pendingSaves = React.useRef(new Set<Promise<unknown>>());
  const lastSaved = React.useRef(new Map<string, SpacePlacementFragment>());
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

  // On the stage: what has a position. What sits on a thing in the room is drawn inside it.
  const staged = React.useMemo(() => space.placements.filter((placement) => localPose(placement) !== null), [space.placements]);
  const world = React.useMemo(() => worldPoses(staged), [staged]);
  // Where each is seen: one that drove off stands where its body is, not at its frame.
  const seen = React.useMemo(
    () =>
      new Map(
        [...world].map(([agent, pose]) => {
          const own = bodies.get(agent);
          const body = own?.movable ? matrixOf(own.body?.affineMatrix) : null;
          return [agent, body ? pose.clone().multiply(body) : pose] as const;
        }),
      ),
    [world, bodies],
  );
  const bounds = React.useMemo(() => roomBox(staged, seen), [staged, seen]);
  const extents = React.useMemo(() => new Map(staged.map((placement) => [placement.agent.id, placement.agent.extent as unknown])), [staged]);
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
      const carries = carriesOf(placement, bodies.get(placement.agent.id));
      const pose = world.get(placement.agent.id);
      if (!carries || !pose) continue;
      found.set(placement.agent.id, { id: placement.agent.id, name: placement.agent.name, world: pose, dynamic: carries === "dynamic", slots: placement.agent.slots });
    }
    return found;
  }, [bodies, staged, world]);
  const chosen = staged.find((placement) => placement.agent.id === selected) ?? null;
  // One selection, one move in the thing's history: when it ends (Done, Escape, another thing
  // selected, the page left) and the thing was left somewhere else, a `place` task records it.
  const heldAgent = chosen?.agent.id ?? null;
  React.useEffect(() => {
    if (!heldAgent) return;
    const before = placementsRef.current.find((placement) => placement.agent.id === heldAgent);
    if (!before) return;
    const from = whereaboutsOf(before);
    const { takenOut } = store.getState();
    lastSaved.current.delete(heldAgent);
    takenOut.delete(heldAgent);
    return () => {
      void Promise.allSettled([...pendingSaves.current]).then(() => {
        if (takenOut.has(heldAgent)) return;
        const now = lastSaved.current.get(heldAgent) ?? placementsRef.current.find((placement) => placement.agent.id === heldAgent);
        if (!now || whereaboutsOf(now) === from) return;
        return recordRef.current(now).catch(reportErrorAs(`Couldn't keep ${before.agent.name}'s move in its history`));
      });
    };
  }, [heldAgent, store]);
  const isFree = React.useCallback((placement: Placement) => !placement.on && (detached.has(placement.agent.id) || !isResting(placement)), [detached]);

  /** Where an agent is drawn now: what sits in a slot that moves is not where the room says. */
  const poseNow = React.useCallback(
    (agent: string) => {
      const frame = drawn.get(agent)?.frame;
      if (!frame) return world.get(agent);
      frame.updateWorldMatrix(true, false);
      return frame.matrixWorld.clone();
    },
    [drawn, world],
  );
  /** A carrier as it is now: its slots that move, where they are drawn. */
  const carrierNow = React.useCallback(
    (id: string | null): Carrier | null => {
      const carrier = id ? carriers.get(id) : undefined;
      if (!carrier) return null;
      const anchors = bodies.get(carrier.id)?.anchors;
      const slots = carrier.slots.map((slot) => {
        const anchor = anchors?.get(slot.id);
        const pose = anchor ? anchorPose(drawn.get(carrier.id), anchor) : null;
        return pose ? { ...slot, affineMatrix: fromMatrix4(pose) } : slot;
      });
      return { ...carrier, world: poseNow(carrier.id) ?? carrier.world, slots };
    },
    [bodies, carriers, drawn, poseNow],
  );
  const seatFor = React.useCallback<SeatFor>(
    (agent, footprint, hit, turn, claimed) => seatAt({ point: hit.point, turn, agent, footprint, carrier: carrierNow(hit.carrier), claimed }),
    [carrierNow],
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

  /** Resize a thing's box: its extent, kept for everyone. */
  const resizeNow = placing.resize;
  const resize = React.useCallback(
    async (placement: Placement, extent: [number, number, number]) => {
      try {
        await resizeNow(placement.agent.id, extent);
        return true;
      } catch (error) {
        reportErrorAs(`Couldn't resize ${placement.agent.name}`)(error);
        return false;
      }
    },
    [resizeNow],
  );

  // Things that have no size yet: dropped in, they get a box first, to be resized here.
  const { data: things } = useThingsQuery();
  const unsized = React.useMemo(
    () =>
      new Set([
        ...(things?.agents ?? []).filter((thing) => !thing.placeable).map((thing) => thing.id),
        ...space.placements.filter(({ agent }) => agent.kind === AgentKind.Thing && !agent.placeable).map(({ agent }) => agent.id),
      ]),
    [things, space.placements],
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
        const bare = unsized.has(agent.id);
        const seat = seatFor(agent.id, bare ? DEFAULT_BOX : here?.agent.extent, at, yawOf(world.get(agent.id)), claimed);
        if (typeof seat === "string") {
          toast.error(`${agent.label ?? "It"}: ${seat}`);
          return;
        }
        if (seat.slot) claimed.add(seat.slot);
        // A drop from the sidebar is a hand move of its own: kept in the thing's history at once.
        void (bare ? placing.resize(agent.id, DEFAULT_BOX) : Promise.resolve())
          .then(() => place(agent.id, seat.pose, here?.role, { on: seat.on, slot: seat.slot }))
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
      selected,
      tool,
      target,
      showSlots,
      dragging: held !== undefined || isOver,
      bodies,
      drawn,
      isFree,
      onSelect: (placement) => {
        if (!onGizmo.current) store.getState().select(placement.agent.id);
      },
      onCenter: (placement) => {
        if (!onGizmo.current) store.getState().center(placement.agent.id);
      },
      onGizmo: () => {
        onGizmo.current = true;
      },
      onPosed: (placement, local) => {
        const kept = seatFromLocal(placement, local);
        void place(placement.agent.id, kept.pose, placement.role, kept.seat).catch(reportErrorAs(`Couldn't move ${placement.agent.name}`));
      },
      onResized: (placement, scale) => resize(placement, resized(placement.agent.extent, scale)),
    }),
    [selected, tool, held, isFree, isOver, place, bodies, drawn, resize, showSlots, store, target],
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
    const pose = poseNow(placement.agent.id);
    if (!pose) return;
    setDetached((current) => new Set(current).add(placement.agent.id));
    if (!placement.on) return;
    void place(placement.agent.id, fromMatrix4(pose), placement.role).catch(reportErrorAs(`Couldn't detach ${placement.agent.name}`));
  };
  /** Attach: it falls straight down onto what is under it (or the floor), and rests there. */
  const attach = (placement: Placement) => {
    const pose = poseNow(placement.agent.id);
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

  const actions: ThingActions = {
    isFree,
    toggleAttached: (placement) => {
      if (isFree(placement)) attach(placement);
      else detach(placement);
      store.getState().setTool("move");
    },
    takeOut: (placement) => {
      undetach(placement.agent.id);
      removeFromRoom(placement.agent);
    },
    confirm: (placement) => {
      const local = localPose(placement);
      if (!local) return;
      const kept = seatFromLocal(placement, local);
      once(() => place(placement.agent.id, kept.pose, placement.role, kept.seat).catch(reportErrorAs(`Couldn't confirm ${placement.agent.name}`)));
    },
  };

  const onArrow = (by: Tool, { axis, sign, big }: ArrowPress) => {
    if (!chosen) return;
    if (by === "move") {
      const step = sign * (big ? NUDGE_BIG : NUDGE);
      if (axis === "vertical") nudge(chosen, step, 0);
      else nudge(chosen, 0, step);
    } else if (by === "turn" && axis === "horizontal") {
      turn(chosen, -sign * (big ? 90 : TURN_STEP));
    } else if (by === "resize" && axis === "vertical" && resizable(chosen)) {
      const factor = 1 + sign * (big ? 0.25 : 0.05);
      once(() => resize(chosen, resized(chosen.agent.extent, { x: factor, y: factor, z: factor })));
    }
  };
  useStageKeys({
    // Not while a thing is in the hand: letting go of it comes first.
    active: visible && held === undefined,
    box,
    canResize: !!chosen && resizable(chosen),
    onArrow,
    onToggleAttached: () => chosen && actions.toggleAttached(chosen),
  });

  return (
    <div
      ref={(element) => {
        box.current = element;
        drop(element);
      }}
      // Each press starts clean; a gizmo claims its own after this.
      onPointerDownCapture={() => {
        onGizmo.current = false;
      }}
      className={cn("relative h-full w-full overflow-hidden rounded-lg text-foreground", !seeThrough && "dark bg-black", isOver && "ring-2 ring-inset ring-primary")}
    >
      <Canvas
        // Always, not on demand as mikro: the scene bloks ease their joints over frames without asking for them.
        frameloop={visible ? "always" : "never"}
        className="absolute! inset-0 select-none"
        gl={roomRenderer}
        // No tone mapping, as in mikro: a colour is shown as it is.
        flat
        camera={{ position: [4, 3, 4], fov: 40, near: 0.01, far: 200 }}
        onPointerMissed={(event) => {
          // A right press misses too (`contextmenu`): it may be the start of an orbit.
          if (event.type === "click" && !onGizmo.current) store.getState().select(null);
        }}
      >
        <StageBridge handle={stage} />
        <StageContextMenu stage={stage} />
        <ambientLight intensity={0.8} />
        <directionalLight position={[3, 6, 4]} intensity={1.5} />
        <directionalLight position={[-4, 3, -2]} intensity={0.5} />
        <RoomGrid />
        <StageCamera active={visible} box={bounds} world={seen} extents={extents} />
        <BlokStageScope>
          <StagedRoom roots={roots} childrenOf={childrenOf} callbacks={callbacks} grab={{ stage, placements: staged, seatFor, onSeat, setTarget, setHeld }} />
        </BlokStageScope>
        <TaughtRoutes space={space.id} world={world} />
      </Canvas>

      <StageTitle space={space} />
      <StageScaleBar />
      <StageBar onAdd={onAdd} />
      <StageMenu placements={staged} actions={actions} onAdd={onAdd} />

      {held !== undefined && (
        <p
          className={cn(
            "pointer-events-none absolute left-1/2 top-3 z-30 -translate-x-1/2 rounded bg-background/90 px-2 py-1 text-xs shadow-sm",
            held ? "text-destructive" : "text-muted-foreground",
          )}
        >
          {held ?? "Let go to put it down here"}
        </p>
      )}

      {staged.length === 0 && (
        <p className="pointer-events-none absolute inset-x-0 top-1/2 text-center text-sm text-muted-foreground">Nothing stands here yet. Press Add, or drag a thing in from the sidebar.</p>
      )}

      {chosen && held === undefined && (
        <SelectionCard placement={chosen} body={bodies.get(chosen.agent.id)} actions={actions} onTurn={(degrees) => turn(chosen, degrees)} onResize={(extent) => void resize(chosen, extent)} />
      )}

      <ShortcutsSheet groups={STAGE_SHORTCUTS} open={shortcuts} onOpenChange={store.getState().setShortcuts} active={visible} />
    </div>
  );
};
