import * as React from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";

import { asStructure } from "@arkitektio/bsx/renderer/bloks/shared/index";
import { useSceneNotice } from "@arkitektio/bsx/renderer/bloks/scene/context";
import { useBlok, useEventAction, useValue, type BlokRenderArgs } from "@arkitektio/bsx/renderer/runtime/index";
import {
  MountGroup,
  useMountDebugPanel,
  useMountExtent,
  useMountObject,
  useMountReady,
} from "@/core/blok/mount/MountGroup";
import type { MountFrame } from "@/core/blok/mount/frame";
import { useGetSceneQuery } from "@/mikro/api/graphql";
import { Scene } from "@/mikro/components/scene/Scene";
import {
  SceneHostGuard,
  useLiveScene,
  useSceneScopeBridge,
  useSceneWorldBoxGetter,
} from "@/mikro/components/scene/sceneHost";

import { mikroSceneMountSchema } from "./index";

/** Per canvas, the mount that holds its volume compositor: it takes over the render loop. */
const compositorOwners = new WeakMap<object, string>();

const useCompositorClaim = (id: string): boolean => {
  const gl = useThree((state) => state.gl);
  const [owns, setOwns] = React.useState(false);
  React.useEffect(() => {
    const owner = compositorOwners.get(gl);
    if (owner && owner !== id) return;
    compositorOwners.set(gl, id);
    setOwns(true);
    return () => {
      if (compositorOwners.get(gl) === id) compositorOwners.delete(gl);
      setOwns(false);
    };
  }, [gl, id]);
  return owns;
};

const sized = new THREE.Box3();

/**
 * The scene's layers, once its stores are built: in the mount's frame, framed by the stage.
 *
 * Ready only once a layer has put something with a size under the mount. The bricks load
 * after the mount does, and the stage frames a mount once, when it says it is ready: said
 * at once, the stage framed an empty group (its fallback, a box tens of centimetres wide)
 * and a scene a fraction of a millimetre across stayed an invisible speck in it.
 */
const ReadyScene = () => {
  const frame = useMountObject();
  const [hasSize, setHasSize] = React.useState(false);
  useFrame(() => {
    if (hasSize || !frame) return;
    sized.setFromObject(frame);
    if (!sized.isEmpty()) setHasSize(true);
  });
  useMountReady(hasSize);
  // The renderer's debug panel, for the stage to switch on in its settings (debug mode).
  // The stage draws it beside its canvas, where the scene's stores are not: bridged.
  const Bridge = useSceneScopeBridge();
  const DebugPanel = React.useMemo(() => {
    const Panel = () => (
      <Bridge>
        <Scene.DebugPanel />
      </Bridge>
    );
    return Panel;
  }, [Bridge]);
  useMountDebugPanel(DebugPanel);
  // Where the layers lie, before a brick has drawn: what "center on the mounts" frames.
  useMountExtent(useSceneWorldBoxGetter());
  return <Scene.Mount frame={frame} />;
};

/**
 * A mikro scene's 3D layers in a `Scene`: its world (axes, units, reference) placed by its
 * mikro-style `transform` onto the stage, viewed by the stage's camera. One per stage.
 */
export const MikroSceneMountRender = ({ component }: BlokRenderArgs) => {
  const blok = useBlok(component, mikroSceneMountSchema);
  const value = asStructure(useValue(blok.value));
  const transform = useValue(blok.transform);
  const output = useValue(blok.output);
  const onClick = useEventAction(blok, "onClick");
  const live = useValue(blok.live) ?? true;
  const webgpu = useThree(
    (state) => (state.gl as unknown as { backend?: { isWebGPUBackend?: boolean } }).backend?.isWebGPUBackend === true,
  );
  const owns = useCompositorClaim(component.id);
  const { data, error } = useGetSceneQuery({
    variables: { id: String(value?.object ?? "") },
    skip: !value,
    // As ScenePage: a layer whose placement cannot condense nulls that field, not the scene.
    errorPolicy: "all",
  });
  const scene = data?.scene ?? null;
  useLiveScene(scene?.id ?? "", live && scene !== null);

  const world = scene?.worldCoordinateSystem ?? null;
  const frame = React.useMemo<MountFrame | null>(
    () =>
      world
        ? {
            reference: world.reference ?? null,
            axes: world.axes.map((axis) => ({ name: axis.name, type: String(axis.type), unit: axis.unit ?? null })),
          }
        : null,
    [world],
  );

  const problem = !value
    ? null
    : !webgpu
      ? "A mikro scene draws with WebGPU, which this browser does not offer."
      : !owns
        ? "A stage holds one mikro scene: this one is not drawn."
        : !data && error
          ? `The scene could not be loaded: ${error.message}`
          : null;
  useSceneNotice(problem ? "A mikro scene cannot be drawn" : null, problem ?? undefined);

  if (!scene || !frame || !webgpu || !owns) return null;
  return (
    <MountGroup id={component.id} label={scene.name} frame={frame} transform={transform} output={output} onClick={onClick}>
      <Scene.Provider scene={scene} brandTheme={false}>
        <SceneHostGuard>
          <ReadyScene />
        </SceneHostGuard>
      </Scene.Provider>
    </MountGroup>
  );
};
