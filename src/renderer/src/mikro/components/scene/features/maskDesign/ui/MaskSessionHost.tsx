import { useEffect, useMemo, useRef } from "react";

import { useDatalayerEndpoint } from "@/core/connection/arkitekt/host";
import type { MikroClient } from "@/core/data/zarr/store/types";
import { useMikro } from "@/mikro/api/funcs";
import { createWindowReader } from "@/mikro/lib/zarr/windowReader";
import { useSceneStoreApi } from "../../../platform/stores/sceneStore";
import { useMaskDesignStore, useMaskDesignStoreApi } from "../store/maskDesignStore";

/**
 * What a mask session needs from outside the canvas, mounted once per scene
 * by the toolbar while a session is open:
 *
 * - **The window reader**, which needs the mikro client (React context the
 *   R3F canvas does not bridge): the wand reads the image through it, and an
 *   edit session reads the base mask.
 * - **The base layer hidden while it is edited.** The draft draws the base's
 *   loaded chunks itself, edits included, so an erased object looks erased;
 *   the layer underneath would show it through. Shown again when the session
 *   is discarded; after a commit it stays hidden, the new mask's layer in its
 *   place.
 */
export const MaskSessionHost = () => {
  const baseLayerId = useMaskDesignStore((s) => s.session?.base?.layerId ?? null);
  return (
    <>
      <MaskWindowReaderHost />
      {baseLayerId && <BaseLayerHider layerId={baseLayerId} />}
    </>
  );
};

const MaskWindowReaderHost = () => {
  const client = useMikro() as MikroClient | undefined;
  const datalayer = useDatalayerEndpoint();
  const live = useRef({ client, datalayer });
  live.current = { client, datalayer };
  const maskApi = useMaskDesignStoreApi();
  const reader = useMemo(
    () =>
      createWindowReader(() => {
        const { client: c, datalayer: d } = live.current;
        return c && d ? { client: c, datalayer: d } : null;
      }),
    [],
  );
  useEffect(() => {
    maskApi.getState().setWindowReader(reader);
    return () => {
      maskApi.getState().setWindowReader(null);
      reader.dispose();
    };
  }, [maskApi, reader]);
  return null;
};

const BaseLayerHider = ({ layerId }: { layerId: string }) => {
  const sceneApi = useSceneStoreApi();
  const maskApi = useMaskDesignStoreApi();
  useEffect(() => {
    const scene = sceneApi.getState();
    const layer = scene.layers.find((candidate) => candidate.id === layerId);
    if (!layer || layer.visible === false) return;
    scene.updateLayer({ ...layer, visible: false });
    return () => {
      if (maskApi.getState().keepBaseHidden) return;
      const now = sceneApi.getState();
      const current = now.layers.find((candidate) => candidate.id === layerId);
      if (current && current.visible === false) now.updateLayer({ ...current, visible: true });
    };
  }, [layerId, sceneApi, maskApi]);
  return null;
};
