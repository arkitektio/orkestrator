import * as THREE from "three";
import { asNavControls, zoomCameraBy } from "./keyboardNavigation";
import { ZOOM_STEP, worldUnitsPerPixelAt } from "./sceneNavigation";
import { type ScrollGestureSetting, createScrollClassifier } from "./scrollGesture";

/** How strongly a pinch's deltaY scales the view. */
const PINCH_ZOOM_PER_DELTA = 0.01;

const scratchRight = new THREE.Vector3();
const scratchUp = new THREE.Vector3();

export type ScrollNavigationOptions = {
  element: HTMLElement;
  camera: THREE.Camera;
  /** R3F's installed controls; nothing is attached without any. */
  controls: unknown;
  setting: ScrollGestureSetting;
  /** Whether a swipe orbits (3D) or pans (2D), read per event. */
  orbits: () => boolean;
  /** An event that is someone else's: left untouched. */
  skip?: (event: WheelEvent) => boolean;
  /** After the view moved. */
  onMove: () => void;
};

/**
 * Trackpad navigation for an OrbitControls rig: a two-finger swipe pans (2D) or orbits (3D), a
 * pinch zooms in proportion. A mouse wheel stays the controls' own.
 *
 * OrbitControls knows only "wheel = dolly, one fixed step per event", so the events claimed here
 * are stopped in the CAPTURE phase, before its listener on the canvas. Returns the detach.
 */
export const attachScrollNavigation = (options: ScrollNavigationOptions): (() => void) => {
  const { element, camera, controls, setting, orbits, skip, onMove } = options;
  const ctrl = asNavControls(controls);
  if (!ctrl) return () => undefined;
  const orbit = controls as {
    getPolarAngle?: () => number;
    setPolarAngle?: (value: number) => void;
  };
  const classify = createScrollClassifier();

  const onWheel = (event: WheelEvent) => {
    if (event.target !== element || skip?.(event)) return;
    // `wheelDeltaX/Y` are Chromium's legacy tick fields, not in lib.dom.
    const legacy = event as WheelEvent & { wheelDeltaX?: number; wheelDeltaY?: number };
    const intent = classify(
      {
        deltaX: event.deltaX,
        deltaY: event.deltaY,
        deltaMode: event.deltaMode,
        ctrlKey: event.ctrlKey,
        timeStamp: event.timeStamp,
        wheelDeltaX: legacy.wheelDeltaX,
        wheelDeltaY: legacy.wheelDeltaY,
        devicePixelRatio: window.devicePixelRatio,
      },
      setting,
    );
    if (intent === "zoom") return; // the controls' wheel, as always

    event.preventDefault();
    event.stopPropagation();
    const height = element.clientHeight || 1;

    if (intent === "pinch") {
      const factor = Math.min(
        ZOOM_STEP,
        Math.max(1 / ZOOM_STEP, Math.exp(-event.deltaY * PINCH_ZOOM_PER_DELTA)),
      );
      zoomCameraBy(camera, ctrl, factor);
    } else if (orbits()) {
      // Orbit like a drag of the same length: a full viewport height of
      // swipe is one turn, as OrbitControls' own rotate speed has it.
      const turn = (2 * Math.PI) / height;
      if (ctrl.getAzimuthalAngle && ctrl.setAzimuthalAngle) {
        ctrl.setAzimuthalAngle(ctrl.getAzimuthalAngle() + event.deltaX * turn);
      }
      if (orbit.getPolarAngle && orbit.setPolarAngle) {
        orbit.setPolarAngle(orbit.getPolarAngle() + event.deltaY * turn);
      }
    } else {
      // Pan like a scroll: scrolling down moves the view down the image.
      const perPixel = worldUnitsPerPixelAt(
        camera as { isOrthographicCamera?: boolean; zoom?: number; fov?: number },
        camera.position.distanceTo(ctrl.target),
        height,
      );
      scratchRight.setFromMatrixColumn(camera.matrix, 0).multiplyScalar(event.deltaX * perPixel);
      scratchUp.setFromMatrixColumn(camera.matrix, 1).multiplyScalar(-event.deltaY * perPixel);
      scratchRight.add(scratchUp);
      camera.position.add(scratchRight);
      ctrl.target.add(scratchRight);
      ctrl.update();
    }

    // The controls never saw this event: a start/end pair tells the initial
    // fit that the user has taken the camera.
    ctrl.dispatchEvent?.({ type: "start" });
    ctrl.dispatchEvent?.({ type: "end" });
    onMove();
  };

  window.addEventListener("wheel", onWheel, { passive: false, capture: true });
  return () => window.removeEventListener("wheel", onWheel, { capture: true });
};
