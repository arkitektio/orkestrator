import { CLICK_SLOP_PX } from "@/core/data/scene/input/clickSlop";
import { cn } from "@/core/util/utils";
import { useThemeColour } from "@arkitektio/bsx/renderer/bloks/scene/colour";
import { Html, TransformControls } from "@react-three/drei";
import { type ThreeEvent, createPortal, useFrame, useThree } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";
import type { SpacePlacementFragment } from "../../api/graphql";
import { AgentBlok, FitToExtent } from "./AgentLook";
import { AtAnchor } from "./AtAnchor";
import { type DrawnAgents, useDrawn } from "./anchors";
import { RangeMark, ReachMark } from "./ReachMark";
import { SlotMark } from "./SlotMark";
import type { CarrierMark } from "./landing";
import { boxOf, isAffine, localPose } from "./stageMath";
import type { Tool } from "./stageStore";
import { type AgentBody, matrixOf } from "./useBodies";
import { GRABBED } from "./useGrab";
import { useThingModel } from "./useThingModel";

export type Placement = SpacePlacementFragment;

/** How deep the stage draws things on things, as the server lets them sit. */
const MAX_DEPTH = 16;

/** What a placement's meshes take, for a drop: anywhere on top, or in its slots. */
export const carriesOf = (placement: Placement, own: AgentBody | undefined): CarrierMark["carries"] => {
  if (placement.agent.thing?.dynamicSlots) return "dynamic";
  return placement.agent.slots.some((slot) => !slot.dynamic && drawable(slot, own)) ? "fixed" : undefined;
};

/** Whether the stage knows where a slot is: at its pose, or at its anchor. */
const drawable = (slot: { id: string; affineMatrix?: unknown }, own: AgentBody | undefined) => isAffine(slot.affineMatrix) || !!own?.anchors.has(slot.id);

export type StageCallbacks = {
  /** The selected agent. */
  selected: string | null;
  tool: Tool;
  /** The slot a drag aims at. */
  target: string | null;
  /** Every slot of every placed agent drawn, named and marked taken or free ("Show slots"). */
  showSlots: boolean;
  /** Every robot's reach is drawn, not only the selected one's. */
  showReach: boolean;
  /** Every robot's drive range is drawn, not only the selected one's. */
  showRange: boolean;
  /** Something is being dragged (a thing picked up, or a drop from the sidebar): carriers show where it could go. */
  dragging: boolean;
  /** What each agent says of itself, by agent. Its reach is drawn when selected, and for all while something is dragged. */
  bodies: ReadonlyMap<string, AgentBody>;
  /** Where each agent and the points of its scene blok are drawn, kept here as they come and go. */
  drawn: DrawnAgents;
  isFree: (placement: Placement) => boolean;
  onSelect: (placement: Placement) => void;
  onCenter: (placement: Placement) => void;
  onGrab: (placement: Placement, group: THREE.Group, event: ThreeEvent<PointerEvent>) => void;
  /** A gizmo was pressed: the click that follows is not one on what is behind it. */
  onGizmo: () => void;
  onPosed: (placement: Placement, local: THREE.Matrix4) => void;
  onResized: (placement: Placement, scale: THREE.Vector3) => Promise<boolean>;
};

/** Whether a placement's size can be changed on the stage: a thing drawn as its box. One with a model or a scene blok is fitted into its extent instead. */
export const resizable = (placement: Placement) => !!placement.agent.thing && !placement.agent.thing.model && !placement.agent.defaultBlok;

/** A gizmo at the scene's root: the stage's groups nest in what carries them, a gizmo must not. */
const RootGizmo = (props: React.ComponentProps<typeof TransformControls>) => {
  const scene = useThree((state) => state.scene);
  return createPortal(<TransformControls size={0.7} {...props} />, scene);
};

/** How fast a body follows what it reports, per second: it glides from one report to the next. */
const GLIDE = 6;

/** Where a movable agent's body is in its frame, as it last said. Anything else is at its frame. */
const BodyGroup = ({ pose, children }: { pose: unknown; children: React.ReactNode }) => {
  const group = React.useRef<THREE.Group>(null);
  const placed = React.useRef(false);
  const key = JSON.stringify(pose ?? null);
  const target = React.useMemo(() => {
    const at = { position: new THREE.Vector3(), turn: new THREE.Quaternion() };
    (matrixOf(JSON.parse(key)) ?? new THREE.Matrix4()).decompose(at.position, at.turn, new THREE.Vector3());
    return at;
  }, [key]);
  useFrame((_, delta) => {
    if (!group.current) return;
    const share = placed.current ? 1 - Math.exp(-GLIDE * delta) : 1;
    placed.current = true;
    group.current.position.lerp(target.position, share);
    group.current.quaternion.slerp(target.turn, share);
  });
  return <group ref={group}>{children}</group>;
};

/** The box a driving agent is on its way to, outlined on the floor plan of its frame. */
const Destination = ({ pose, edges, height }: { pose: unknown; edges: THREE.BufferGeometry; height: number }) => {
  const colour = useThemeColour("chart-2");
  const key = JSON.stringify(pose);
  const matrix = React.useMemo(() => matrixOf(JSON.parse(key)), [key]);
  if (!matrix) return null;
  return (
    <group matrixAutoUpdate={false} matrix={matrix}>
      <lineSegments geometry={edges} position={[0, height / 2, 0]} raycast={() => null}>
        <lineBasicMaterial color={colour} transparent opacity={0.6} />
      </lineSegments>
    </group>
  );
};

/** What belongs to a slot of `agent`: at the slot's anchor when it has one, else where its pose puts it. */
const InSlot = ({
  slot,
  agent,
  anchors,
  drawn,
  children,
}: {
  slot: { id: string; affineMatrix?: unknown } | null | undefined;
  agent: string;
  anchors: AgentBody["anchors"] | undefined;
  drawn: DrawnAgents;
  children: React.ReactNode;
}) => {
  const anchor = slot ? anchors?.get(slot.id) : undefined;
  if (!anchor) return <>{children}</>;
  return (
    <AtAnchor agent={agent} anchor={anchor} pose={slot?.affineMatrix} drawn={drawn}>
      {children}
    </AtAnchor>
  );
};

/** What is not certain about where it is, for its label. */
const doubtOf = (placement: Placement, own: AgentBody | undefined): string => {
  if (placement.state === "UNSURE") return " · is it here?";
  if (own?.body?.state === "UNSURE") return " · unsure where it is";
  return placement.state === "MOVING" || own?.body?.state === "MOVING" ? " · moving" : "";
};

/**
 * One placement on the stage, posed in what carries it: its body (a carrier others land on
 * when it takes things), its name, its fixed slots and what sits on it. Clicked it is
 * selected: then, by the tool chosen, it is dragged elsewhere, turned or resized with a gizmo.
 */
export const StagedPlacement = ({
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
  const selected = stage.selected === placement.agent.id;
  const tool = selected ? stage.tool : null;
  const free = stage.isFree(placement);
  const poseKey = JSON.stringify([placement.affineMatrix, placement.slot?.affineMatrix]);
  // Keyed by value: a room re-read around the same pose moves nothing.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const matrix = React.useMemo(() => localPose(placement) ?? new THREE.Matrix4(), [poseKey]);
  const [group, setGroup] = React.useState<THREE.Group | null>(null);
  const [body, setBody] = React.useState<THREE.Mesh | null>(null);
  const gizmoHeld = React.useRef(false);
  React.useLayoutEffect(() => {
    // While the gizmo or the pointer holds the group it is theirs: what arrives live meanwhile
    // does not snap it back. Letting go stages where it was left, which brings the pose back.
    if (!group || gizmoHeld.current || group.userData[GRABBED]) return;
    matrix.decompose(group.position, group.quaternion, group.scale);
  }, [group, matrix]);

  const thing = placement.agent.thing;
  const [width, height, depthSide] = boxOf(placement.agent.extent);
  // A new size is drawn by the box itself: the resize gizmo's stretch is let go.
  React.useLayoutEffect(() => {
    body?.scale.set(1, 1, 1);
  }, [body, width, height, depthSide]);
  const { bodies } = stage;
  const own = React.useMemo(() => bodies.get(placement.agent.id), [bodies, placement.agent.id]);
  const carries = carriesOf(placement, own);
  const surface = thing?.label === "surface";
  const colour = useThemeColour(selected ? "primary" : surface ? "muted-foreground" : "chart-2");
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

  const { drawn } = stage;
  const agent = placement.agent.id;
  const onAnchor = useDrawn(drawn, agent, group);
  const click = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    // The end of a drag that moved the view or the thing is no click.
    if (event.delta > CLICK_SLOP_PX) return;
    stage.onSelect(placement);
  };
  const doubleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    stage.onCenter(placement);
  };
  const press = (event: ThreeEvent<PointerEvent>) => {
    // Only the selected thing, set to move, is picked up: a press on any other pans the view, as
    // on the floor. A free one moves by its gizmo; the other buttons always move the view.
    if (event.button !== 0 || event.ctrlKey || !group || !selected) return;
    // What stands in front of it was pressed (a plate on the selected bench): the view's.
    if (event.intersections[0]?.eventObject !== event.eventObject) return;
    event.stopPropagation();
    if (tool !== "move" || free) return;
    stage.onGrab(placement, group, event);
  };
  const gizmoPressed = () => {
    gizmoHeld.current = true;
    stage.onGizmo();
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
  // A robot out driving: what is picked up here is its frame, drawn where it was placed.
  const away = !!own?.movable && own.body?.affineMatrix != null;
  const box = (
    <mesh ref={setBody} position={[0, height / 2, 0]} onClick={click} onDoubleClick={doubleClick} onPointerDown={away ? undefined : press} userData={mark}>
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
    ? placement.agent.slots.filter((slot) => drawable(slot, own))
    : stage.dragging && carries === "fixed"
      ? placement.agent.slots.filter((slot) => !slot.dynamic && drawable(slot, own))
      : [];
  const reach = selected || stage.dragging || stage.showReach ? own?.reach : undefined;
  const onIt = depth < MAX_DEPTH ? (childrenOf.get(placement.agent.id) ?? []) : [];

  return (
    <>
      <group ref={setGroup} name={`placement:${placement.id}`}>
        <BodyGroup pose={own?.movable ? own.body?.affineMatrix : null}>
          {looks ? (
            <group onClick={click} onDoubleClick={doubleClick} onPointerDown={away ? undefined : press}>
              {/* Its box stands in until its look has loaded (or when its model cannot be had). */}
              <FitToExtent extent={placement.agent.extent} onFitted={marked} fallback={box}>
                {blok ? <AgentBlok id={blok} onAnchor={onAnchor} /> : model ? <primitive object={model} /> : null}
              </FitToExtent>
            </group>
          ) : (
            box
          )}
          {/* A look shows its box's outline only while selected. */}
          {looks && selected && (
            <lineSegments geometry={edges} position={[0, height / 2, 0]} raycast={() => null}>
              <lineBasicMaterial color={colour} />
            </lineSegments>
          )}
          {reach && <ReachMark reach={reach} strong={selected} />}
          <Html position={[0, height, 0]} center zIndexRange={[10, 0]} style={{ pointerEvents: "none" }}>
            <span
              className={cn(
                "-translate-y-3 whitespace-nowrap rounded bg-background/80 px-1.5 py-0.5 text-[0.7rem] shadow-sm backdrop-blur",
                selected ? "font-medium text-foreground" : "text-muted-foreground",
              )}
            >
              {placement.agent.name}
              {doubtOf(placement, own)}
            </span>
          </Html>
        </BodyGroup>
        {selected && away && (
          <mesh position={[0, height / 2, 0]} onClick={click} onPointerDown={press}>
            <boxGeometry args={[width, height, depthSide]} />
            <meshBasicMaterial color={colour} transparent opacity={0.12} depthWrite={false} />
            <lineSegments geometry={edges} raycast={() => null}>
              <lineBasicMaterial color={colour} transparent opacity={0.6} />
            </lineSegments>
          </mesh>
        )}
        {(selected || stage.showRange) && own?.movable && own.range && <RangeMark range={own.range} />}
        {own?.body?.state === "MOVING" && own.body.movingTo != null && <Destination pose={own.body.movingTo} edges={edges} height={height} />}
        {shownSlots.map((slot) => (
          <InSlot key={slot.id} slot={slot} agent={agent} anchors={own?.anchors} drawn={drawn}>
            <SlotMark
              slot={slot}
              target={stage.target === slot.id}
              label={stage.showSlots ? slot.name : undefined}
              taken={slot.placements.length > 0 || !!slot.fill}
            />
          </InSlot>
        ))}
        {onIt.map((child) => (
          <InSlot key={child.id} slot={child.slot} agent={agent} anchors={own?.anchors} drawn={drawn}>
            <StagedPlacement placement={child} childrenOf={childrenOf} depth={depth + 1} stage={stage} />
          </InSlot>
        ))}
      </group>
      {group && tool === "move" && free && <RootGizmo object={group} mode="translate" onMouseDown={gizmoPressed} onMouseUp={posed} />}
      {/* Resting, it turns only about up (it stays on what it rests on); free, every way. */}
      {group && tool === "turn" && (
        <RootGizmo object={group} mode="rotate" showX={free} showZ={free} onMouseDown={gizmoPressed} onMouseUp={posed} />
      )}
      {body && tool === "resize" && resizable(placement) && <RootGizmo object={body} mode="scale" space="local" onMouseDown={stage.onGizmo} onMouseUp={stretched} />}
    </>
  );
};
