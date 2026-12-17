import { NAVIGATE_BUTTONS_3D } from "@/core/data/scene/camera/navigateButtons";
import { createWebGPURendererFactory } from "@/core/data/scene/gpu/createWebGPURenderer";
import { useKeepTabLive } from "@/core/tabs/keepLive";
import { useTabVisible } from "@/core/tabs/TabVisibilityContext";
import { useThemeColour } from "@arkitektio/bsx/renderer/bloks/scene/colour";
import { OrbitControls } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";
import { SlotMark } from "./SlotMark";
import { boxOf, isAffine } from "./stageMath";
import { useThingModel } from "./useThingModel";
import { AgentBlok, BlokStageScope, FitToExtent } from "./AgentLook";

/** The thing view's renderer: as the room stage's, WebGPU with WebGL2 where there is none. */
const thingRenderer = createWebGPURendererFactory({ label: "thing", allowWebGLFallback: true, antialias: true });

type ThingLike = { model?: string | null; extent?: readonly number[] | null; blok?: string | null };
type SlotLike = { id: string; affineMatrix?: unknown; extent?: readonly number[] | null; dynamic: boolean };

/** A floor under the thing: 10 cm cells, a little wider than it is. */
const Floor = ({ size }: { size: number }) => {
  const grid = React.useMemo(() => {
    const span = Math.max(1, Math.ceil(size * 3));
    const helper = new THREE.GridHelper(span, span * 10, "#8b8b8b", "#8b8b8b");
    const material = helper.material as THREE.LineBasicMaterial;
    material.transparent = true;
    material.opacity = 0.3;
    material.depthWrite = false;
    return helper;
  }, [size]);
  React.useEffect(() => () => grid.dispose(), [grid]);
  return <primitive object={grid} raycast={() => null} />;
};

/** The thing itself: its scene blok (its uploaded model) fitted into its extent, else the box of its extent, with its fixed slots outlined. */
const Body = ({ thing, slots }: { thing: ThingLike; slots: readonly SlotLike[] }) => {
  const model = useThingModel(thing.blok ? null : thing.model);
  const [width, height, depth] = boxOf(thing.extent);
  const colour = useThemeColour("chart-2");
  const edges = React.useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(width, height, depth)), [width, height, depth]);
  React.useEffect(() => () => edges.dispose(), [edges]);
  const box = (
    <mesh position={[0, height / 2, 0]}>
      <boxGeometry args={[width, height, depth]} />
      <meshStandardMaterial color={colour} />
      <lineSegments geometry={edges} raycast={() => null}>
        <lineBasicMaterial color={colour} />
      </lineSegments>
    </mesh>
  );
  return (
    <>
      {thing.blok || model ? (
        <FitToExtent extent={thing.extent} fallback={box}>
          {thing.blok ? <AgentBlok id={thing.blok} /> : model ? <primitive object={model} /> : null}
        </FitToExtent>
      ) : (
        box
      )}
      {slots
        .filter((slot) => !slot.dynamic && isAffine(slot.affineMatrix))
        .map((slot) => (
          <SlotMark key={slot.id} slot={slot} target={false} />
        ))}
    </>
  );
};

/**
 * A thing on its own, to look at: its model (else its box) on a floor, its fixed slots
 * outlined, the camera framing it by its size. Turn the view with the mouse.
 */
export const ThingModelView = ({ thing, slots }: { thing: ThingLike; slots: readonly SlotLike[] }) => {
  useKeepTabLive();
  const visible = useTabVisible();
  const [width, height, depth] = boxOf(thing.extent);
  const size = Math.max(width, height, depth);
  // Far enough to see all of it, from a little above and to the side.
  const distance = Math.max(0.6, size * 2.2);
  return (
    <Canvas
      frameloop={visible ? "always" : "never"}
      gl={thingRenderer}
      camera={{ position: [distance * 0.8, height / 2 + distance * 0.55, distance], fov: 35, near: 0.005, far: 100 }}
    >
      <ambientLight intensity={0.8} />
      <directionalLight position={[3, 6, 4]} intensity={1.5} />
      <directionalLight position={[-4, 3, -2]} intensity={0.5} />
      <Floor size={size} />
      <BlokStageScope>
        <Body thing={thing} slots={slots} />
      </BlokStageScope>
      <OrbitControls makeDefault enableDamping target={[0, height / 2, 0]} mouseButtons={NAVIGATE_BUTTONS_3D} />
    </Canvas>
  );
};
