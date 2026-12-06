import { useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { EXCLUDE_FROM_CAPTURE } from "@/core/data/scene/capture/captureVisibility";
import { VIEW_PLANES, type ViewPlane } from "@/core/data/scene/coords/viewAxes";
import { stepSceneZ } from "@/core/data/scene/camera/sceneNavigation";
import { computeSceneWorldBox } from "../../platform/camera/sceneFit";
import { sceneZExtent } from "../../platform/coords/worldTransform";
import { isTypingTarget } from "../../platform/input/keyboardTarget";
import { PreviewLine, type PreviewLineHandle } from "../../platform/draw/PreviewLine";
import { layersPlanKey } from "../../platform/model/layerPlanKey";
import { designArmedOf, useModeStoreApi } from "../../platform/stores/modeStore";
import { useSceneStore, useSceneStoreApi } from "../../platform/stores/sceneStore";
import { useViewerStoreApi } from "../../platform/stores/viewerStore";
import {
  WORLD_AXIS_COLORS,
  cursorAtDepth,
  cursorToPanel,
  panelToCursor,
  sliceStepForKey,
  useQuadLink,
  type QuadLinkState,
} from "./quadLink";

type PanControls = {
  target: THREE.Vector3;
  update: () => void;
  addEventListener: (type: string, handler: () => void) => void;
  removeEventListener: (type: string, handler: () => void) => void;
};

/** A press that moves less than this many pixels is a click, not a pan. */
const CLICK_SLOP_PX = 4;
/** How long after a wheel or press a zoom change still counts as the user's. */
const USER_INPUT_WINDOW_MS = 400;

const isOrtho = (camera: THREE.Camera): camera is THREE.OrthographicCamera =>
  (camera as THREE.OrthographicCamera).isOrthographicCamera === true;

/**
 * A slice panel's half of the quad link, inside its canvas (`inCanvas`):
 *
 * - the cursor's component along this panel's depth IS its slice, and the
 *   panel centres on the cursor when ANOTHER panel moved it;
 * - scrubbing the slice here (the panel's Z slider) moves the cursor along
 *   that depth, and a click (no drag) in Navigate or Probe (or Design, with
 *   no tool held) puts it under the pointer;
 * - the cross-section zoom is shared: a hand zoom here sets it, and the panel
 *   follows the others';
 * - a crosshair through the cursor: where the other two planes cut this one,
 *   each line in its world axis' colour — hidden while a tool is held (it
 *   runs through what is being drawn) or when the quad's toggle says so;
 * - the slice keys and Shift + wheel step THIS panel while the pointer is
 *   over it (the page's own are the 3D scope's, which has no slice).
 *
 * Every write is value-deduped against what this panel last applied, so the
 * echo of its own write never comes back as a second move.
 */
export const QuadFollowerLink = ({ panel }: { panel: ViewPlane }) => {
  const { link } = useQuadLink();
  const camera = useThree((state) => state.camera);
  const controls = useThree((state) => state.controls) as unknown as PanControls | null;
  const size = useThree((state) => state.size);
  const gl = useThree((state) => state.gl);
  const invalidate = useThree((state) => state.invalidate);
  const sceneApi = useSceneStoreApi();
  const viewerApi = useViewerStoreApi();
  const modeApi = useModeStoreApi();
  const view = VIEW_PLANES[panel];

  const remap = () => sceneApi.getState().displayRemap;
  /** The depth this panel last set from the cursor: its own echo. */
  const appliedDepth = useRef<number | null>(null);
  /** The zoom this panel last applied or published. */
  const appliedZoom = useRef<number | null>(null);
  /** When the pointer or the wheel last touched this canvas. */
  const lastInputAt = useRef(0);
  const gesturing = useRef(false);

  const horizontalRef = useRef<PreviewLineHandle | null>(null);
  const verticalRef = useRef<PreviewLineHandle | null>(null);
  // Cold: the plan key moves only on structural edits (P9c/P17).
  const layersKey = useSceneStore((state) => layersPlanKey(state.layers));
  const box = useMemo(
    () => computeSceneWorldBox(sceneApi.getState().layers),
    // The key STANDS FOR the layers array read via getState().
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [layersKey, sceneApi],
  );

  // Cursor → slice, centre, crosshair. Re-run on a new rig or a resize:
  // `InitialCameraFit` refits then (in a layout effect, before this one), and
  // the panel has to come back onto the cursor afterwards.
  useEffect(() => {
    const centreOn = (x: number, y: number) => {
      const target = controls?.target ?? new THREE.Vector3(camera.position.x, camera.position.y, 0);
      const dx = x - target.x;
      const dy = y - target.y;
      if (dx === 0 && dy === 0) return;
      camera.position.x += dx;
      camera.position.y += dy;
      if (controls) {
        controls.target.x += dx;
        controls.target.y += dy;
        controls.update();
      }
    };

    const drawCrosshair = (point: readonly [number, number, number]) => {
      if (!box) return;
      const [x, y, z] = point;
      const padX = (box.max.x - box.min.x) * 0.05 + 1e-3;
      const padY = (box.max.y - box.min.y) * 0.05 + 1e-3;
      horizontalRef.current?.setPoints([
        [box.min.x - padX, y, z],
        [box.max.x + padX, y, z],
      ]);
      verticalRef.current?.setPoints([
        [x, box.min.y - padY, z],
        [x, box.max.y + padY, z],
      ]);
    };

    const apply = (state: QuadLinkState, recentre: boolean) => {
      if (!state.cursor) return;
      const point = cursorToPanel(state.cursor, view, remap());
      const viewer = viewerApi.getState();
      if (viewer.currentZ !== point[2]) {
        appliedDepth.current = point[2];
        viewer.setCurrentZ(point[2]);
      }
      if (recentre) centreOn(point[0], point[1]);
      drawCrosshair(point);
      invalidate();
    };

    apply(link.getState(), true);
    return link.subscribe((state, previous) => {
      if (state.cursor === previous.cursor) return;
      apply(state, state.cursorSource !== panel);
    });
    // `remap` reads the store when called; `view` is a constant per panel.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [link, panel, camera, controls, size.width, size.height, box, viewerApi, invalidate]);

  // Slice scrubbed here → the cursor follows along this panel's depth.
  useEffect(
    () =>
      viewerApi.subscribe((state, previous) => {
        if (state.currentZ === previous.currentZ) return;
        if (state.currentZ === appliedDepth.current) return;
        const { cursor } = link.getState();
        if (!cursor) return;
        appliedDepth.current = state.currentZ;
        link.getState().setCursor(cursorAtDepth(cursor, view, remap(), state.currentZ), panel);
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [link, panel, viewerApi],
  );

  // The shared cross-section zoom.
  useEffect(() => {
    if (!isOrtho(camera)) return undefined;
    const applyZoom = (zoom: number | null) => {
      if (zoom === null || !(zoom > 0) || camera.zoom === zoom) return;
      appliedZoom.current = zoom;
      camera.zoom = zoom;
      camera.updateProjectionMatrix();
      controls?.update();
      invalidate();
    };
    // `InitialCameraFit` has just fitted this rig (its layout effect runs
    // before this effect): offer that zoom, then take the shared one.
    if (camera.zoom !== appliedZoom.current) link.getState().offerFitZoom(panel, camera.zoom);
    applyZoom(link.getState().zoom);
    const offLink = link.subscribe((state, previous) => {
      if (state.zoom !== previous.zoom && state.zoomSource !== panel) applyZoom(state.zoom);
    });

    if (!controls) return offLink;
    const onStart = () => {
      gesturing.current = true;
    };
    const onEnd = () => {
      gesturing.current = false;
    };
    // A zoom is the user's when it happens inside a gesture or right after a
    // press or a wheel tick here (a trackpad pinch drives the camera without
    // the controls' start/end). Anything else — the fit, our own applyZoom —
    // is not published.
    const onChange = () => {
      if (camera.zoom === appliedZoom.current) return;
      const byUser = gesturing.current || performance.now() - lastInputAt.current < USER_INPUT_WINDOW_MS;
      if (!byUser) return;
      appliedZoom.current = camera.zoom;
      link.getState().setZoom(camera.zoom, panel);
    };
    controls.addEventListener("start", onStart);
    controls.addEventListener("end", onEnd);
    controls.addEventListener("change", onChange);
    return () => {
      offLink();
      controls.removeEventListener("start", onStart);
      controls.removeEventListener("end", onEnd);
      controls.removeEventListener("change", onChange);
    };
  }, [link, panel, camera, controls, size.width, size.height, invalidate]);

  // A click (no drag) puts the cursor under the pointer, on this slice.
  useEffect(() => {
    const element = gl.domElement;
    let down: { x: number; y: number } | null = null;
    const onDown = (event: PointerEvent) => {
      lastInputAt.current = performance.now();
      down = event.button === 0 ? { x: event.clientX, y: event.clientY } : null;
    };
    const onWheel = () => {
      lastInputAt.current = performance.now();
    };
    const onUp = (event: PointerEvent) => {
      const start = down;
      down = null;
      if (!start || event.button !== 0) return;
      if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > CLICK_SLOP_PX) return;
      // DESIGN too, between tools: with no tool's key held the press was the hand's.
      const modes = modeApi.getState();
      const mode = modes.interactionMode;
      if (mode !== "NAVIGATE" && mode !== "PROBE" && !(mode === "DESIGN" && !designArmedOf(modes))) return;
      const rect = element.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const hit = new THREE.Vector3(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
        0,
      ).unproject(camera);
      const depth = viewerApi.getState().currentZ;
      link.getState().setCursor(panelToCursor([hit.x, hit.y, depth], view, remap()), panel);
    };
    element.addEventListener("pointerdown", onDown);
    element.addEventListener("pointerup", onUp);
    element.addEventListener("wheel", onWheel, { passive: true });
    return () => {
      element.removeEventListener("pointerdown", onDown);
      element.removeEventListener("pointerup", onUp);
      element.removeEventListener("wheel", onWheel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, camera, link, panel, modeApi, viewerApi]);

  // The pointer over this panel makes it the one the slice keys step.
  useEffect(() => {
    const element = gl.domElement;
    const step = (slices: number) => {
      const extent = sceneZExtent(sceneApi.getState().layers);
      if (!extent) return;
      const viewer = viewerApi.getState();
      let next = viewer.currentZ;
      for (let index = 0; index < Math.abs(slices); index++) next = stepSceneZ(extent, next, slices > 0 ? 1 : -1);
      // The cursor follows through the subscription above.
      if (next !== viewer.currentZ) viewer.setCurrentZ(next);
    };
    const onEnter = () => link.getState().setHovered(panel);
    const onLeave = () => {
      if (link.getState().hovered === panel) link.getState().setHovered(null);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (link.getState().hovered !== panel) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTypingTarget(event.target as { tagName?: string; isContentEditable?: boolean } | null)) return;
      const slices = sliceStepForKey(event.code, event.shiftKey);
      if (slices === null) return;
      event.preventDefault();
      step(slices);
    };
    // Capture, and stopped: the controls on the canvas would dolly on the same tick.
    const onWheel = (event: WheelEvent) => {
      if (!event.shiftKey || event.target !== element) return;
      event.preventDefault();
      event.stopPropagation();
      // Some platforms turn a shifted wheel into a horizontal one.
      const delta = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
      if (delta !== 0) step(delta > 0 ? 1 : -1);
    };
    element.addEventListener("pointerenter", onEnter);
    element.addEventListener("pointerleave", onLeave);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("wheel", onWheel, { passive: false, capture: true });
    return () => {
      onLeave();
      element.removeEventListener("pointerenter", onEnter);
      element.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("wheel", onWheel, { capture: true });
    };
  }, [gl, link, panel, sceneApi, viewerApi]);

  // The crosshair steps aside for a held tool, and for the quad's toggle.
  const crosshairRef = useRef<THREE.Group>(null);
  useEffect(() => {
    const show = () => {
      const group = crosshairRef.current;
      if (!group) return;
      const visible = link.getState().crosshair && !designArmedOf(modeApi.getState());
      if (group.visible === visible) return;
      group.visible = visible;
      invalidate();
    };
    show();
    const offLink = link.subscribe((state, previous) => {
      if (state.crosshair !== previous.crosshair) show();
    });
    const offMode = modeApi.subscribe(show);
    return () => {
      offLink();
      offMode();
    };
  }, [link, modeApi, invalidate]);

  return (
    // Furniture: never baked into screenshots or captures.
    <group ref={crosshairRef} userData={{ [EXCLUDE_FROM_CAPTURE]: true }}>
      {/* The horizontal line runs along screen x, the world axis view[0]. */}
      <PreviewLine ref={horizontalRef} color={WORLD_AXIS_COLORS[view[0]]} lineWidth={1} renderOrder={8} />
      <PreviewLine ref={verticalRef} color={WORLD_AXIS_COLORS[view[1]]} lineWidth={1} renderOrder={8} />
    </group>
  );
};
