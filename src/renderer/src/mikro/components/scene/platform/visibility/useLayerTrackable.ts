import { useEffect, useRef, type RefObject } from "react";
import type * as THREE from "three";
import { useViewerStore, type TrackableObject } from "../stores/viewerStore";

/**
 * Register a layer's object with the scene's trackables — and register it
 * AGAIN whenever the object behind the ref changes.
 *
 * The second half is the point. A brick layer draws nothing until its plan
 * has nodes, its pool exists and its material is compiled, so the group this
 * ref names mounts LATE, and it unmounts whenever the pool is rebuilt. A
 * registration made once at mount put a ref in the set whose `current` was
 * still null: the visibility pass skipped the layer (no object, no view
 * range), the planner planned the coarsest level only (all it can do without
 * a range) — and nothing ran visibility again when the group finally
 * appeared, because the trackable set had not changed. Whether the layer
 * ever refined then depended on the camera moving afterwards: a fit or a
 * resize that happened to land after the shader compile, or the user's hand.
 * With the camera at rest (a quad panel, a 2D view opened on a warm cache)
 * it sat on the coarsest level until touched.
 *
 * Re-registering publishes a new trackable set, which is what the visibility
 * tracker, and everything else that reads the layers' boxes, listens to.
 */
export function useTrackableRegistration(
  register: (trackable: TrackableObject) => void,
  unregister: (trackable: TrackableObject) => void,
  kind: TrackableObject["kind"],
  id: string,
  ref: RefObject<THREE.Object3D | undefined | null>,
): void {
  const registered = useRef<{ trackable: TrackableObject; object: THREE.Object3D | null } | null>(null);

  // No dependency list: a ref's `current` moves without telling React, so
  // the only place to see it is after each commit. One identity compare.
  useEffect(() => {
    const object = ref.current ?? null;
    const last = registered.current;
    if (last && last.object === object && last.trackable.id === id && last.trackable.kind === kind) return;
    if (last) unregister(last.trackable);
    const trackable: TrackableObject = { kind, id, ref: ref as TrackableObject["ref"] };
    registered.current = { trackable, object };
    register(trackable);
  });

  useEffect(
    () => () => {
      if (registered.current) unregister(registered.current.trackable);
      registered.current = null;
    },
    [unregister],
  );
}

/** A layer's group, tracked for visibility (see `useTrackableRegistration`). */
export function useLayerTrackable(
  layerId: string,
  ref: RefObject<THREE.Object3D | undefined | null>,
): void {
  const register = useViewerStore((s) => s.register);
  const unregister = useViewerStore((s) => s.unregister);
  useTrackableRegistration(register, unregister, "layer", layerId, ref);
}
