import type { ComponentType } from "react";
import * as THREE from "three";

/**
 * The mounts a stage holds, for the view to be centred on them: a mikro scene, a
 * live video. A stage makes one (`createMountRegistry`) and hands it to the
 * canvas, where each `MountGroup` registers, and to its controls, which ask for
 * the view to be centred (`requestCenter`); the camera rig hears the ask.
 *
 * A mount may also hand the stage a debug panel (`debugPanel`): the stage lists
 * it in its settings while debug mode is on, and draws the ones switched on
 * (`debugOpen`) over the canvas. The panel is the mount's, already carrying
 * whatever contexts it needs: the stage knows nothing of it.
 *
 * A mount's extent is what it DECLARES when it can (a mikro scene knows where its
 * layers lie before a brick has drawn), else what it has drawn so far, else where
 * it stands. So "center on the mounts" finds a mount that shows nothing yet.
 */

/** A box in a mount's own space (its units, before the stage places it). */
export type MountBox = { min: [number, number, number]; max: [number, number, number] };

export type MountEntry = {
  id: string;
  /** What the controls call it: the scene's name, the stream's title. */
  label: string;
  /** The group the mount's content stands in; its world matrix places the declared box. */
  object: THREE.Object3D;
  /** The box the content declares, in the mount's own space, or null when it knows none. */
  extent: () => MountBox | null;
  /** The mount's own debug panel, drawn by the stage over its canvas when switched on. */
  debugPanel: ComponentType | null;
};

/** Which mounts to centre on: all of them (null) or these ids. */
export type CenterRequest = readonly string[] | null;

export type MountRegistry = {
  register: (entry: MountEntry) => () => void;
  subscribe: (listener: () => void) => () => void;
  /** The registered mounts, in the order they came; a new array on every change. */
  list: () => readonly MountEntry[];
  requestCenter: (which: CenterRequest) => void;
  onCenterRequest: (listener: (which: CenterRequest) => void) => () => void;
  /** The mounts whose debug panel is switched on; a new array on every change. */
  debugOpen: () => readonly string[];
  setDebugOpen: (id: string, open: boolean) => void;
};

export const createMountRegistry = (): MountRegistry => {
  let entries: readonly MountEntry[] = [];
  let debugOpen: readonly string[] = [];
  const listeners = new Set<() => void>();
  const centerListeners = new Set<(which: CenterRequest) => void>();
  const changed = () => listeners.forEach((listener) => listener());
  return {
    register: (entry) => {
      entries = [...entries.filter((other) => other.id !== entry.id), entry];
      changed();
      return () => {
        if (!entries.includes(entry)) return;
        entries = entries.filter((other) => other !== entry);
        changed();
      };
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    list: () => entries,
    requestCenter: (which) => centerListeners.forEach((listener) => listener(which)),
    debugOpen: () => debugOpen,
    setDebugOpen: (id, open) => {
      if (debugOpen.includes(id) === open) return;
      debugOpen = open ? [...debugOpen, id] : debugOpen.filter((other) => other !== id);
      changed();
    },
    onCenterRequest: (listener) => {
      centerListeners.add(listener);
      return () => void centerListeners.delete(listener);
    },
  };
};

const declared = new THREE.Box3();
const measured = new THREE.Box3();
const origin = new THREE.Vector3();

/**
 * Where some mounts lie on the stage, in world units: each mount's declared box
 * through its world matrix, else the box of what it has drawn. `extent` is null
 * when none has a size, and `origins` then spans where the mounts stand (a
 * point for one), so the view can still be turned to them.
 */
export const mountsWorldBox = (
  entries: readonly MountEntry[],
): { extent: THREE.Box3 | null; origins: THREE.Box3 } => {
  const extent = new THREE.Box3();
  const origins = new THREE.Box3();
  for (const entry of entries) {
    entry.object.updateWorldMatrix(true, true);
    origins.expandByPoint(entry.object.getWorldPosition(origin));
    const box = entry.extent();
    if (box) {
      declared.min.set(...box.min);
      declared.max.set(...box.max);
      if (!declared.isEmpty()) {
        extent.union(declared.applyMatrix4(entry.object.matrixWorld));
        continue;
      }
    }
    measured.setFromObject(entry.object);
    if (!measured.isEmpty()) extent.union(measured);
  }
  return { extent: extent.isEmpty() ? null : extent, origins };
};
