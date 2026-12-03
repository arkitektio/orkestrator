import { useMemo } from "react";
import * as THREE from "three";
import { useDrawEffect } from "@/core/data/scene/stores/useDrawEffect";
import { computeSceneWorldBox } from "../../../platform/camera/sceneFit";
import { useSceneStoreApi } from "../../../platform/stores/sceneStore";
import { useBrickStore } from "../store/brickSlice";

/** Faint enough to read as "something is here", not as data. */
const OUTLINE_COLOR = 0x9ca3af;
const OUTLINE_OPACITY = 0.45;

const noRaycast = () => {};

/**
 * The outline of every layer on screen whose pool was not admitted
 * (`brickSlice.deferredLayers`, `admitPools`): a whole plate in view draws its
 * wells as boxes until a zoom leaves few enough of them to load. Drawn from
 * metadata (`computeSceneWorldBox`): a deferred layer has no pool, so nothing
 * of its own is mounted. Not pickable.
 */
export const DeferredPlaceholders = () => {
  const deferred = useBrickStore((s) => s.deferredLayers);
  const sceneStoreApi = useSceneStoreApi();
  const group = useMemo(() => new THREE.Group(), []);

  useDrawEffect(() => {
    if (deferred.length === 0) return;
    // Read, not subscribed: the list changes when the set of boxes does, and
    // a layer's placement does not move while it is deferred.
    const byId = new Map(sceneStoreApi.getState().layers.map((layer) => [layer.id, layer]));
    const material = new THREE.LineBasicMaterial({
      color: OUTLINE_COLOR,
      transparent: true,
      opacity: OUTLINE_OPACITY,
      depthWrite: false,
      toneMapped: false,
    });
    const geometries: THREE.BufferGeometry[] = [];
    for (const id of deferred) {
      const layer = byId.get(id);
      const box = layer ? computeSceneWorldBox([layer]) : null;
      if (!box) continue;
      const size = box.getSize(new THREE.Vector3());
      const solid = new THREE.BoxGeometry(size.x || 1e-6, size.y || 1e-6, size.z || 1e-6);
      const geometry = new THREE.EdgesGeometry(solid);
      solid.dispose();
      geometries.push(geometry);
      const outline = new THREE.LineSegments(geometry, material);
      box.getCenter(outline.position);
      outline.raycast = noRaycast;
      outline.name = `deferred:${id}`;
      group.add(outline);
    }
    return () => {
      group.clear();
      for (const geometry of geometries) geometry.dispose();
      material.dispose();
    };
  }, [deferred, group, sceneStoreApi]);

  return <primitive object={group} />;
};
