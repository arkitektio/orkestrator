import { useCallback, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { usePressLedger } from "../../platform/input/sceneInput";
import { useModeStore } from "../../platform/stores/modeStore";
import { PreviewLine, type PreviewLineHandle } from "../../platform/draw/PreviewLine";
import {
  useRoiSelectionStore,
  useRoiSelectionStoreApi,
} from "./roiSelectionStore";
import { useRoiDrawingStore } from "./roiDrawingStore";
import { createRafCoalescer } from "@/core/data/scene/perf/rafCoalesce";
import { DRAG_THRESHOLD_PX, intersectDrawPlane, placeFlatCapture } from "./drawGesture";
import { rectangleOutline } from "./roiOutline";

/** The marquee sits on the same plane it hits, lifted clear of it. */
const MARQUEE_Z = 0.1;

/** The hit quad's smallest side; it grows with the view (`placeFlatCapture`). */
const MARQUEE_CAPTURE_SIZE = 80000;

function normalizeBounds(start: THREE.Vector3, end: THREE.Vector3) {
  return {
    minX: Math.min(start.x, end.x),
    maxX: Math.max(start.x, end.x),
    minY: Math.min(start.y, end.y),
    maxY: Math.max(start.y, end.y),
  };
}

function isContained(
  selectionBounds: ReturnType<typeof normalizeBounds>,
  roiBounds: { minX: number; maxX: number; minY: number; maxY: number },
) {
  return (
    roiBounds.minX >= selectionBounds.minX &&
    roiBounds.maxX <= selectionBounds.maxX &&
    roiBounds.minY >= selectionBounds.minY &&
    roiBounds.maxY <= selectionBounds.maxY
  );
}

export const RectangleDrawer = () => {
  const interactionMode = useModeStore((s) => s.interactionMode);
  const displayMode = useModeStore((s) => s.displayMode);
  const ledger = usePressLedger();
  const activeTool = useRoiDrawingStore((s) => s.activeTool);
  const replaceSelectedRois = useRoiSelectionStore((s) => s.replaceSelectedRois);
  const mergeSelectedRois = useRoiSelectionStore((s) => s.mergeSelectedRois);
  const clearSelectedRois = useRoiSelectionStore((s) => s.clearSelectedRois);
  // Read the visible ROIs at COMMIT time instead of subscribing: the annotation
  // layer re-mints that map whenever its shown set changes (a scrub, a draw,
  // a live event), and subscribing to an object re-rendered this drawer every
  // time it did (P17/P9c).
  const selectionApi = useRoiSelectionStoreApi();
  const invalidate = useThree((s) => s.invalidate);

  const startRef = useRef<THREE.Vector3 | null>(null);
  const cursorRef = useRef<THREE.Vector3 | null>(null);
  const scratch = useRef(new THREE.Vector3());
  const previewRef = useRef<PreviewLineHandle | null>(null);
  const captureRef = useRef<THREE.Mesh | null>(null);

  // Under the camera, not at the origin: an image placed far out would
  // otherwise lie past the quad's edge, where no press reaches the marquee.
  useFrame(({ camera }) => {
    if (captureRef.current) {
      placeFlatCapture(captureRef.current, camera as THREE.OrthographicCamera, 0, MARQUEE_CAPTURE_SIZE);
    }
  });

  const paint = useCallback(() => {
    const start = startRef.current;
    const cursor = cursorRef.current;
    previewRef.current?.setPoints(
      start && cursor ? rectangleOutline(start, cursor, MARQUEE_Z) : [],
    );
    invalidate();
  }, [invalidate]);

  const paintCoalescer = useMemo(
    () => createRafCoalescer<() => void>((run) => run()),
    [],
  );
  useEffect(() => () => paintCoalescer.cancel(), [paintCoalescer]);

  const endSession = useCallback(() => {
    startRef.current = null;
    cursorRef.current = null;
    paintCoalescer.cancel();
    previewRef.current?.clear();
    invalidate();
  }, [paintCoalescer, invalidate]);

  /** Select what the marquee holds, from its start to `end`. */
  const commitMarquee = useCallback(
    (end: THREE.Vector3, append: boolean) => {
      const start = startRef.current;
      if (!start) return;
      const selectionBounds = normalizeBounds(start, end);
      const containedRois = Object.values(selectionApi.getState().visibleRois)
        .flatMap((layerRois) => [...layerRois.values()])
        .filter((roi) => isContained(selectionBounds, roi.bounds))
        .map(({ bounds: _bounds, ...roi }) => roi);

      if (append) mergeSelectedRois(containedRois);
      else replaceSelectedRois(containedRois);
      endSession();
    },
    [selectionApi, mergeSelectedRois, replaceSelectedRois, endSession],
  );

  // Every press ends at the ledger (`platform/input/pressLedger.ts`), after
  // the plane's own `onPointerUp` had its chance. A marquee still open then
  // was let go where the plane could not see it (outside the canvas, over a
  // panel): it selects what it held when last seen. A press with no release
  // at all (a cancelled pointer, a lost window) selects nothing.
  useEffect(
    () =>
      ledger.onEnd((end) => {
        if (!startRef.current) return;
        if (end.reason === "released" && cursorRef.current) {
          commitMarquee(cursorRef.current, end.press.shift);
          return;
        }
        endSession();
      }),
    [ledger, commitMarquee, endSession],
  );

  // The marquee is the Select *tool* of ANNOTATE mode, and it is 2D-only — the
  // toolbar hides it in 3D (`features/annotations/modeCompat.ts`), so this is belt and braces.
  if (
    displayMode !== "2D" ||
    interactionMode !== "ANNOTATE" ||
    activeTool !== "SELECT"
  ) {
    return null;
  }

  // Never `event.point`: under pointer capture R3F replays the press-time
  // intersection, so it freezes as soon as the drag leaves the plane.
  const pointOnPlane = (event: ThreeEvent<PointerEvent>) =>
    intersectDrawPlane(event.ray, 0, scratch.current);

  return (
    <group>
      {/* Note: this plane sits at z=0 while the shape drawer's sits at z=0.01.
          They are mutually exclusive by tool, so they never both hit-test —
          don't "unify" them into two overlapping full-scene targets. */}
      <mesh
        ref={captureRef}
        position={[0, 0, 0]}
        scale={MARQUEE_CAPTURE_SIZE}
        onClick={(e) => {
          // A click that ends a camera press (Space + drag) is not a deselect.
          if (ledger.owner() === "camera") return;
          e.stopPropagation();
          // Only a real click clears the selection. Without the distance gate,
          // the click R3F synthesizes at the end of a marquee drag ran here with
          // the session already torn down and wiped the selection just made.
          if (!startRef.current && e.delta <= DRAG_THRESHOLD_PX) {
            clearSelectedRois();
          }
        }}
        onPointerDown={(e) => {
          // The camera's press (Space held, or the middle or right button):
          // the marquee waits.
          if (ledger.owner() === "camera") return;
          const hit = pointOnPlane(e);
          if (!hit) return;
          e.stopPropagation();
          (e.target as Element).setPointerCapture?.(e.pointerId);
          startRef.current = hit.clone();
          cursorRef.current = hit.clone();
          paintCoalescer.schedule(paint);
        }}
        onPointerMove={(e) => {
          if (!startRef.current) return;
          e.stopPropagation();
          const hit = pointOnPlane(e);
          if (!hit) return;
          cursorRef.current = hit.clone();
          paintCoalescer.schedule(paint);
        }}
        onPointerUp={(e) => {
          const start = startRef.current;
          if (!start) return;
          e.stopPropagation();
          (e.target as Element).releasePointerCapture?.(e.pointerId);

          const hit = pointOnPlane(e);
          commitMarquee(hit ? hit.clone() : (cursorRef.current ?? start), e.shiftKey);
        }}
      >
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial visible={false} />
      </mesh>

      <PreviewLine ref={previewRef} color="#fafafa" lineWidth={2} />
    </group>
  );
};
