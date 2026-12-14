import { layerIndexOf } from "../model/layerPlanKey";
import { useSceneStore } from "./sceneStore";

/**
 * A flat layer's `renderOrder`: its kind's band (an image plane's 1, a label plane's 2,
 * so a mask stays above the picture it outlines), and within the band the layer's place
 * in the scene, back to front, as the panel restacks it (`reorderLayers`). Coplanar
 * transparent planes are drawn by `renderOrder` first: without the offset they would draw
 * in the order their meshes were made. A scalar selector: re-renders only when the
 * layer's place changes.
 */
export const useStackOrder = (layerId: string, band: number): number => {
  const index = useSceneStore((s) => layerIndexOf(s.layers).get(layerId) ?? 0);
  return band + index / 1000;
};
