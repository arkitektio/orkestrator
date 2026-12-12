import type { Structure } from "@/core/types";

/**
 * The mesh row of the probe menu (`shell/SceneProbeMenu`): which mesh
 * collection the id-buffer pick under the pixel hit. Pure, so it is testable
 * without a canvas.
 */

/** The slice of a scene layer the resolution reads. */
export type ContextLayer = {
  id: string;
  __typename?: string;
  collection?: { id: string } | null;
};

/** The mesh collection a picked layer shows; null for any other layer. */
export const meshCollectionStructure = (
  layerId: string,
  layers: readonly ContextLayer[],
): Structure | null => {
  const layer = layers.find((candidate) => candidate.id === layerId);
  if (!layer || layer.__typename !== "MeshLayer" || !layer.collection) return null;
  return { identifier: "@mikro/meshcollection", id: String(layer.collection.id) };
};
