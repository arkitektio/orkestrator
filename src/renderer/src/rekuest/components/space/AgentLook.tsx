import MaterializedBlokRenderer from "@/rekuest/components/MaterializedBlokRenderer";
import { useMaterializedBlokQuery } from "@/rekuest/api/graphql";
import { createSceneStore, SceneStoreProvider } from "@arkitektio/bsx/renderer/bloks/scene/context";
import { type BlokSceneAnchors, BlokSceneAnchorsProvider, BlokSceneEmbedProvider, BlokSceneInertProvider } from "@arkitektio/bsx/renderer/bloks/scene/index";
import { useFrame } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";
import { fitToExtent, meshSignature, type Fit } from "./fit";

/**
 * What a scene blok needs inside a canvas of our own (the room stage, a thing's view): a scene
 * store, and to know it is embedded (its `Scene` only adds its models). Inert: the stage, not
 * the blok, answers clicks and drags.
 */
export const BlokStageScope = ({ children }: { children: React.ReactNode }) => {
  const store = React.useMemo(() => createSceneStore(), []);
  return (
    <SceneStoreProvider value={store}>
      <BlokSceneEmbedProvider value={true}>
        <BlokSceneInertProvider value={true}>{children}</BlokSceneInertProvider>
      </BlokSceneEmbedProvider>
    </SceneStoreProvider>
  );
};

/** How often (in frames) what is drawn is looked at again: a model arriving is refitted. */
const CHECK_EVERY = 20;

/**
 * Its children fitted into `extent` (RFC-2): measured by their meshes (a loading placeholder,
 * outlines and labels left out), scaled uniformly to fit inside the box, and moved so the base
 * centre of what they draw is the origin. Refitted only when the meshes drawn change, never as
 * a robot moves its joints. Without an extent they are drawn as they were made.
 *
 * `fallback` is drawn while nothing is measured yet (the blok loads, or its model is missing);
 * `onFitted` hears the meshes each time they are fitted.
 */
export const FitToExtent = ({
  extent,
  children,
  fallback,
  onFitted,
}: {
  extent: readonly number[] | null | undefined;
  children: React.ReactNode;
  fallback?: React.ReactNode;
  onFitted?: (meshes: readonly THREE.Mesh[]) => void;
}) => {
  const outer = React.useRef<THREE.Group>(null);
  const inner = React.useRef<THREE.Group>(null);
  const seen = React.useRef<string | null>(null);
  const frames = React.useRef(0);
  const [fitted, setFitted] = React.useState(false);
  const extentKey = JSON.stringify(extent ?? null);

  const refit = React.useCallback(() => {
    if (!outer.current || !inner.current) return;
    const result: Fit | null = fitToExtent(outer.current, inner.current, extent);
    setFitted(!!result);
    if (result) onFitted?.(result.meshes);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [extentKey, onFitted]);

  // A new extent fits what is there again.
  React.useEffect(() => {
    seen.current = null;
  }, [extentKey]);

  useFrame(() => {
    frames.current += 1;
    if (frames.current % CHECK_EVERY !== 0 || !inner.current) return;
    const signature = meshSignature(inner.current);
    if (signature === seen.current) return;
    seen.current = signature;
    refit();
  });

  return (
    <group ref={outer}>
      <group ref={inner}>{children}</group>
      {!fitted && fallback}
    </group>
  );
};

const NO_ANCHORS: BlokSceneAnchors = () => undefined;

/** An agent's scene blok (`MaterializedBlok`), drawn inside the canvas that is open. `onAnchor` hears its `<Anchor>`s come and go. */
export const AgentBlok = ({ id, onAnchor = NO_ANCHORS }: { id: string; onAnchor?: BlokSceneAnchors }) => {
  const { data } = useMaterializedBlokQuery({ variables: { id } });
  if (!data?.materializedBlok) return null;
  return (
    <BlokSceneAnchorsProvider value={onAnchor}>
      <MaterializedBlokRenderer embedded surfaceId={`look-${id}`} materializedBlok={data.materializedBlok} />
    </BlokSceneAnchorsProvider>
  );
};
