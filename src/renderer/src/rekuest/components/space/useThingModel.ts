import { Arkitekt, useDatalayerEndpoint } from "@/core/connection/arkitekt/host";
import { isModelRef } from "@/core/model/glb";
import { getRekuestAssetUrl } from "@/rekuest/datalayer/rekuestAccess";
import { instantiate, loadModel } from "@arkitektio/bsx/renderer/bloks/scene/loadModel";
import * as React from "react";
import type * as THREE from "three";
import { useRekuest } from "../../api/hooks";

/**
 * A thing's model (`thing.model`, an asset reference) as its own copy of the scene graph,
 * or null while it loads, when it has none, or when it cannot be had (the stage then draws
 * the thing's box). Loaded models are cached by reference (`loadModel`), so the same model
 * on several things is fetched once.
 */
export const useThingModel = (ref: string | null | undefined): THREE.Object3D | null => {
  const client = useRekuest();
  const endpoint = useDatalayerEndpoint();
  const profileId = Arkitekt.useActiveProfileId();
  const [root, setRoot] = React.useState<THREE.Object3D | null>(null);

  React.useEffect(() => {
    setRoot(null);
    if (!isModelRef(ref) || !endpoint) return;
    let alive = true;
    loadModel(ref, async () => {
      const url = await getRekuestAssetUrl(ref, client, endpoint, profileId);
      const response = await fetch(url);
      if (!response.ok) throw new Error(`The asset store answered ${response.status}.`);
      return new Uint8Array(await response.arrayBuffer());
    })
      .then((loaded) => {
        if (alive) setRoot(instantiate(loaded).root);
      })
      .catch((problem: unknown) => {
        // Drawn as its box instead: a missing model is not worth more than a console line.
        console.warn("[space] a thing's model could not be loaded", ref, problem);
      });
    return () => {
      alive = false;
    };
  }, [client, endpoint, profileId, ref]);

  return root;
};
