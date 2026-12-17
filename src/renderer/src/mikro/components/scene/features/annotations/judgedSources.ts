import type { AnnotationSourceInput } from "@/mikro/api/graphql";
import { TRACED_ON, VISIBLE } from "../../platform/model/judgedRoles";
import { regionParentOf } from "../../platform/model/regionCopies";

/** The slice of a scene layer the rule reads (structural). */
export type SeenLayer = {
  __typename?: string;
  id: string;
  visible?: boolean;
  lens?: { id: string } | null;
  annotationCollection?: { scene?: { id: string } | null } | null;
};

/**
 * What a person had in front of them when a shape was saved: every layer shown,
 * once per lens.
 *
 * `traced_on` is the layer the shape follows: the ones the gesture read its
 * points from, else the data layer the user picked, else the only data shown.
 * With several shown and none picked, nothing says which: all are `visible`.
 *
 * Left out: the scene's own drawings (a shape would be judged on the collection
 * it joins) and fixtures, which are hardware and no data.
 */
export const judgedSources = ({
  sceneId,
  sceneLayers,
  layers,
  followed,
  dataLayerId,
}: {
  sceneId: string;
  sceneLayers: readonly SeenLayer[];
  /** The brick states: their `visible` is the live one, the raw layer's is not. */
  layers: readonly { id: string; visible?: boolean }[];
  followed: readonly string[];
  /** The data layer PIN, not the fallback: a default is nobody's choice. */
  dataLayerId: string | null;
}): AnnotationSourceInput[] => {
  const shown = new Map(layers.map((layer) => [layer.id, layer.visible !== false]));
  const seen = sceneLayers.filter(
    (layer) =>
      layer.lens &&
      layer.__typename !== "FixtureLayer" &&
      layer.annotationCollection?.scene?.id !== sceneId &&
      (shown.get(layer.id) ?? layer.visible !== false),
  );

  const data = seen.filter((layer) => shown.has(layer.id));
  const picked = data.filter((layer) => layer.id === dataLayerId);
  // A region's copy is probed and traced under its own id; its layer has the lens.
  const traced = new Set(
    followed.length > 0
      ? followed.map((id) => regionParentOf(id) ?? id)
      : (picked.length > 0 ? picked : data.length === 1 ? data : []).map((layer) => layer.id),
  );

  // Two layers may draw one lens, and the server takes a lens once.
  const roles = new Map<string, string>();
  for (const layer of seen) {
    if (!layer.lens) continue;
    if (traced.has(layer.id)) roles.set(layer.lens.id, TRACED_ON);
    else if (!roles.has(layer.lens.id)) roles.set(layer.lens.id, VISIBLE);
  }
  return [...roles].map(([lens, role]) => ({ lens, role }));
};
