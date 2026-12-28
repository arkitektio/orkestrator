import type { StoreApi } from "zustand/vanilla";
import { layersPlanKey } from "../../../platform/model/layerPlanKey";
import type { LayerState } from "../../../platform/model/layerModel";
import { buildSliceSignature } from "../../../platform/model/sliceSignature";
import { selectionsFor } from "../../../platform/model/worldSelections";
import type { SceneState } from "../../../platform/stores/sceneStore";
import type { ViewerState } from "../../../platform/stores/viewerStore";
import { buildMergeMembers, cursorCountOf, sourceCountOf } from "../gpu/mergeMembers";
import { planVolumeMergeGroups, type MergeGroup } from "../gpu/volumeMergeGroups";
import type { BrickSlice } from "../store/brickSlice";
import type { LayerBrickPool } from "./brickResidency";

/**
 * Store-level driver for the merged volume passes: pool membership, layers and
 * plan levels in, `brickStore.mergeGroups` out.
 *
 * Every volume layer used to derive the grouping during its own render and
 * rely on its siblings having rendered from the same snapshot. They had not: a
 * member returning to a pool re-rendered itself only, found that a sibling was
 * the primary and drew nothing, while that sibling still drew the old group.
 * One answer, computed once and published, leaves nothing to agree on.
 *
 * SYNCHRONOUS, unlike its two sibling trackers: the groups are read in the
 * same commit as the layers they group.
 *
 * ## A hidden channel stays in its group
 *
 * Hiding a layer drops its plan and then its pool membership, but the merged
 * material must not notice: it is unrolled per member, so losing one is a
 * recompile, and getting it back is another. While siblings keep the pool
 * alive the pool holds every channel's bricks anyway. So a member is
 * REMEMBERED (`GroupMemory`) for as long as the pool object lives, which is
 * exactly how long the material does, and toggling it is one uniform.
 */

/** What a pool's members were last planned with, by layer id. */
type RememberedMember = { lens: LayerState["lens"]; targetLevel: number };
export type GroupMemory = WeakMap<LayerBrickPool, Map<string, RememberedMember>>;

const sameGroup = (a: MergeGroup, b: MergeGroup): boolean =>
  a.primaryId === b.primaryId &&
  a.targetLevel === b.targetLevel &&
  a.memberIds.length === b.memberIds.length &&
  a.memberIds.every(
    (id, index) => id === b.memberIds[index] && a.slotOffsets[id] === b.slotOffsets[id],
  );

/** Every member's group by layer id; `previous` where nothing moved. */
export const deriveMergeGroups = (
  {
    layerPools,
    nodePlans,
    layers,
  }: Pick<BrickSlice, "layerPools" | "nodePlans"> & { layers: readonly LayerState[] },
  previous: BrickSlice["mergeGroups"],
  memory: GroupMemory,
  /** What the layer's bricks would hold NOW (axes, slices, its own selections). */
  contentOf: (layer: LayerState) => string,
): BrickSlice["mergeGroups"] => {
  const layerById = new Map(layers.map((layer) => [layer.id, layer]));
  const next: Record<string, MergeGroup> = {};
  let count = 0;
  let changed = false;
  // One binding object per pool, shared by its members.
  for (const { pool, memberIds } of new Set(Object.values(layerPools))) {
    if (pool.mode !== "3D") continue;
    let remembered = memory.get(pool);
    if (!remembered) memory.set(pool, (remembered = new Map()));
    let content: string | undefined;
    for (const id of memberIds) {
      const layer = layerById.get(id);
      if (!layer) continue;
      content ??= contentOf(layer);
      const targetLevel = nodePlans[id]?.targetLevel;
      if (targetLevel !== undefined) remembered.set(id, { lens: layer.lens, targetLevel });
    }
    // Out of the pool, but still reading exactly what it holds: hidden, or
    // shown again and not replanned yet. Compared with a member as both stand
    // now, not with `pool.sliceSignature`, which lags a time step.
    const absent = [...remembered].flatMap(([id, was]) => {
      if (layerPools[id]) return [];
      const layer = layerById.get(id);
      return layer && layer.lens === was.lens && contentOf(layer) === content ? [id] : [];
    });
    const members = buildMergeMembers({
      memberIds: [...memberIds, ...absent],
      layers,
      targetLevelOf: (id) => nodePlans[id]?.targetLevel ?? remembered.get(id)?.targetLevel,
    });
    for (const group of planVolumeMergeGroups(members)) {
      const before = previous[group.primaryId];
      const settled = before && sameGroup(before, group) ? before : group;
      for (const id of settled.memberIds) {
        next[id] = settled;
        count += 1;
        if (previous[id] !== settled) changed = true;
      }
    }
  }
  return changed || Object.keys(previous).length !== count ? next : previous;
};

/**
 * Everything the grouping reads off the layers. The plan signature has order,
 * kind, visibility and placement; the slot counts are the merge's own, and are
 * never moved by a contrast drag.
 */
const mergeKeyOf = (layers: readonly LayerState[]): string =>
  `${layersPlanKey(layers)}\n${layers
    .map((layer) => `${sourceCountOf(layer)}:${cursorCountOf(layer)}`)
    .join(",")}`;

export function startMergeGroupTracking({
  viewerStore,
  sceneStore,
}: {
  viewerStore: StoreApi<ViewerState & BrickSlice>;
  sceneStore: StoreApi<SceneState>;
}): () => void {
  const memory: GroupMemory = new WeakMap();
  const recompute = () => {
    const state = viewerStore.getState();
    const { layerPools, nodePlans, mergeGroups, setMergeGroups } = state;
    const next = deriveMergeGroups(
      { layerPools, nodePlans, layers: sceneStore.getState().layers },
      mergeGroups,
      memory,
      (layer) => buildSliceSignature(layer, selectionsFor(state, layer.id)),
    );
    if (next !== mergeGroups) setMergeGroups(next);
  };

  let { layerPools: lastPools, nodePlans: lastPlans } = viewerStore.getState();
  const unsubscribeViewer = viewerStore.subscribe((state) => {
    if (state.layerPools === lastPools && state.nodePlans === lastPlans) return;
    lastPools = state.layerPools;
    lastPlans = state.nodePlans;
    recompute();
  });

  let lastLayers = sceneStore.getState().layers;
  let lastKey = mergeKeyOf(lastLayers);
  const unsubscribeScene = sceneStore.subscribe((state) => {
    if (state.layers === lastLayers) return;
    lastLayers = state.layers;
    const key = mergeKeyOf(state.layers);
    if (key === lastKey) return;
    lastKey = key;
    recompute();
  });

  recompute();

  return () => {
    unsubscribeViewer();
    unsubscribeScene();
  };
}
