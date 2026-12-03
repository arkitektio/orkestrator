import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";

import { voxelWorldSizeOf } from "../../../platform/coords/worldTransform";
import { intersectDrawPlane, placeFlatCapture } from "../../../platform/input/flatCapture";
import { usePressLedger } from "../../../platform/input/sceneInput";
import { useModeStoreApi, type MaskToolId } from "../../../platform/stores/modeStore";
import { useSceneStoreApi } from "../../../platform/stores/sceneStore";
import { useViewerStoreApi } from "../../../platform/stores/viewerStore";
import { labelRgb } from "../render/draftColors";
import { PreviewSurface } from "../render/previewSurface";
import { OUTLINE_RENDER_ORDER, PREVIEW_RENDER_ORDER } from "../render/renderOrder";
import type { MaskPlane } from "../session/maskEditor";
import { latticeZOf, planeAtWorld, samePlane, type PlaneFrame } from "../session/planeMapping";
import { planWandWindow, reachesOpenEdge, wandCellOf, type WandImage } from "../session/wandImage";
import { useMaskDesignStoreApi, type MaskDesignState } from "../store/maskDesignStore";
import { fillAt, lassoFill, pickAt, strokeSegment } from "../tools/apply";
import { PREVIEW_ALPHA, PREVIEW_FLOOD_LIMIT, brushPreview, floodPreview, wandPreview } from "../tools/preview";
import type { Point2 } from "../tools/raster";
import { growWandRegion, wandWrite, type WandField, type WandRegion } from "../tools/wand";

/**
 * The capture plane the held mask tools draw through, and what they show
 * BEFORE they act: wherever the pointer rests, the selected tool's preview —
 * the brush's footprint (what it would paint or erase, and the voxels it would
 * spare), the region a fill or the wand would take, the object a pick would
 * choose, the area a lasso closes. The preview and the act run the same
 * geometry (`tools/preview.ts` over `tools/raster.ts`), so they agree.
 */

type Gesture =
  | { kind: "stroke"; tool: "paint" | "erase"; plane: MaskPlane; last: Point2 }
  | { kind: "lasso"; plane: MaskPlane; points: Point2[] };

type At = { plane: MaskPlane; point: Point2 };

/** The wand's last grown region, kept so the click writes exactly what was shown. */
type WandResult = { key: string; image: WandImage; field: WandField; region: WandRegion };

/** Never smaller than this many world units across (`placeFlatCapture`). */
const CAPTURE_MIN_SPAN = 80000;
const RING_SEGMENTS = 64;
/** The heavier previews (fill, pick, wand) run at most this often while the pointer moves… */
const HEAVY_PREVIEW_MS = 50;
/** …and back off to this after one that took longer than a frame. */
const SLOW_PREVIEW_MS = 200;
const FRAME_MS = 16;

const toWorld = (frame: PlaneFrame, plane: MaskPlane, points: readonly Point2[]) => {
  const z = latticeZOf(frame, plane);
  const positions = new Float32Array(points.length * 3);
  const v = new THREE.Vector3();
  points.forEach(([x, y], index) => {
    v.set(x, y, z).applyMatrix4(frame.latticeToWorld);
    positions.set([v.x, v.y, v.z], index * 3);
  });
  return positions;
};

/** A 1-px line, drawn over everything; two of them (dark under light) read on any image. */
const makeLine = (loop: boolean, color: THREE.ColorRepresentation, opacity: number) => {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(3), 3));
  const material = new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true, opacity });
  const line = loop ? new THREE.LineLoop(geometry, material) : new THREE.Line(geometry, material);
  line.renderOrder = OUTLINE_RENDER_ORDER;
  line.frustumCulled = false;
  line.visible = false;
  return line;
};

const setLine = (line: THREE.Line, positions: Float32Array) => {
  line.geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  line.geometry.setDrawRange(0, positions.length / 3);
  line.visible = positions.length >= 6;
};

const wandKeyOf = (state: MaskDesignState, image: WandImage, cell: readonly [number, number]) =>
  `${image.plan.key}|${cell[0]},${cell[1]}|${state.wandSmooth}|${JSON.stringify(state.wandOptions)}`;

export const MaskCapture = ({ frame, sourceLayerId }: { frame: PlaneFrame; sourceLayerId: string }) => {
  const captureRef = useRef<THREE.Mesh>(null);
  const ledger = usePressLedger();
  const modeApi = useModeStoreApi();
  const maskApi = useMaskDesignStoreApi();
  const viewerApi = useViewerStoreApi();
  const sceneApi = useSceneStoreApi();
  const invalidate = useThree((s) => s.invalidate);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const gesture = useRef<Gesture | null>(null);
  const hit = useRef(new THREE.Vector3());
  const hover = useRef<At | null>(null);
  const wand = useRef<WandResult | null>(null);
  const heavy = useRef<{ timer: ReturnType<typeof setTimeout> | null; key: string; slow: boolean }>({
    timer: null,
    key: "",
    slow: false,
  });
  const frameRef = useRef(frame);
  frameRef.current = frame;
  const viewRef = useRef({ camera, size });
  viewRef.current = { camera, size };

  const preview = useMemo(() => new PreviewSurface(), []);
  const ringDark = useMemo(() => makeLine(true, 0x000000, 0.55), []);
  const ringLight = useMemo(() => makeLine(true, 0xffffff, 0.95), []);
  const lassoLine = useMemo(() => makeLine(false, 0xffffff, 0.95), []);
  const lassoFillMesh = useMemo(() => {
    const mesh = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: PREVIEW_ALPHA * 0.6, depthTest: false, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }),
    );
    mesh.renderOrder = PREVIEW_RENDER_ORDER;
    mesh.frustumCulled = false;
    mesh.visible = false;
    return mesh;
  }, []);

  useEffect(
    () => () => {
      preview.dispose();
      for (const object of [ringDark, ringLight, lassoLine, lassoFillMesh]) {
        object.geometry.dispose();
        (object.material as THREE.Material).dispose();
      }
      if (heavy.current.timer) clearTimeout(heavy.current.timer);
    },
    [preview, ringDark, ringLight, lassoLine, lassoFillMesh],
  );

  useFrame(({ camera: current }) => {
    const mesh = captureRef.current;
    if (mesh) placeFlatCapture(mesh, current as THREE.OrthographicCamera, 0.01, CAPTURE_MIN_SPAN);
  });

  /** The pointer on the slice on screen: its plane and lattice point. */
  const locate = (event: ThreeEvent<PointerEvent>): At | null => {
    const currentZ = viewerApi.getState().currentZ;
    const world = intersectDrawPlane(event.ray, currentZ, hit.current);
    return world ? planeAtWorld(frameRef.current, world, currentZ) : null;
  };

  // ── the wand ────────────────────────────────────────────────────────────

  /** Level-0 voxels one screen pixel spans: what decides the level the wand reads. */
  const voxelsPerPixel = () => {
    const { camera: current, size: canvas } = viewRef.current;
    const ortho = current as THREE.OrthographicCamera;
    const zoom = ortho.zoom > 0 ? ortho.zoom : 1;
    const worldPerPixel = Math.abs(ortho.right - ortho.left) / zoom / Math.max(1, canvas.width);
    const voxel = voxelWorldSizeOf(frameRef.current.latticeToWorld)[0];
    return Number.isFinite(worldPerPixel) && voxel > 0 ? worldPerPixel / voxel : 1;
  };

  /** Grow (or reuse) the wand's region at `at`; null while the image is still being read. */
  const wandAt = (at: At): WandResult | null => {
    const state = maskApi.getState();
    const layer = sceneApi.getState().layers.find((candidate) => candidate.id === sourceLayerId);
    if (!layer) return null;
    const plan = planWandWindow({
      layer,
      frame: frameRef.current,
      plane: at.plane,
      seed: at.point,
      voxelsPerPixel: voxelsPerPixel(),
      dimSelections: viewerApi.getState().dimSelections,
    });
    if (!plan) return null;
    const image = state.wandSource.get(plan, at.point);
    if (!image) return null;
    const cell = wandCellOf(image, at.point);
    if (!cell) return null;
    const key = wandKeyOf(state, image, cell);
    if (wand.current?.key === key) return wand.current;
    const field = state.wandSource.field(image, state.wandSmooth);
    const region = growWandRegion(field, cell, state.wandOptions);
    if (!region) return null;
    wand.current = { key, image, field, region };
    return wand.current;
  };

  // ── previews ────────────────────────────────────────────────────────────

  const hideRing = () => {
    ringDark.visible = false;
    ringLight.visible = false;
  };

  /** The heavy previews: the region a fill, a pick or the wand would take. */
  const heavyPreview = (tool: MaskToolId, at: At) => {
    const state = maskApi.getState();
    const editor = state.editor;
    if (!editor) return;
    if (tool === "wand") {
      const result = wandAt(at);
      if (result) preview.show(frameRef.current, at.plane, wandPreview(result.region, result.field.width, result.image.plan.placement, state.activeId));
      else preview.hide();
    } else {
      const flood = floodPreview(
        editor,
        at.plane,
        at.point,
        (value) =>
          tool === "fill" ? (value === state.activeId ? null : labelRgb(state.activeId)) : value === 0 ? null : ([1, 1, 1] as const),
        PREVIEW_FLOOD_LIMIT,
      );
      if (flood.preview) preview.show(frameRef.current, at.plane, flood.preview);
      else preview.hide();
      const hint =
        flood.open && tool === "fill" ? "A large or open region — no preview; a click fills it only if it is closed." : null;
      if (hint !== state.message && (hint || state.message?.startsWith("A large or open region"))) state.setMessage(hint);
    }
    invalidate();
  };

  /** Redraw the selected tool's preview where the pointer last was. */
  const refresh = () => {
    const at = hover.current;
    const tool = modeApi.getState().selectedMaskTool;
    const state = maskApi.getState();
    const editor = state.editor;
    if (!at || !editor || gesture.current?.kind === "lasso") {
      if (!gesture.current) preview.hide();
      hideRing();
      invalidate();
      return;
    }
    if (tool === "paint" || tool === "erase") {
      const footprint = brushPreview(editor, at.plane, at.point, tool, {
        radius: state.brushRadius,
        activeId: state.activeId,
        protectOthers: state.protectOthers,
      });
      if (footprint) preview.show(frameRef.current, at.plane, footprint);
      else preview.hide();
      const radius = Math.max(0.5, state.brushRadius);
      const circle = (r: number): Point2[] =>
        Array.from({ length: RING_SEGMENTS }, (_, k) => {
          const angle = (k / RING_SEGMENTS) * Math.PI * 2;
          return [at.point[0] + Math.cos(angle) * r, at.point[1] + Math.sin(angle) * r] as const;
        });
      // The light ring on the brush's edge, a dark one a screen pixel outside
      // it: one of the two reads on any image.
      setLine(ringLight, toWorld(frameRef.current, at.plane, circle(radius)));
      setLine(ringDark, toWorld(frameRef.current, at.plane, circle(radius + voxelsPerPixel())));
      invalidate();
      return;
    }
    hideRing();
    if (tool === "lasso") {
      preview.hide();
      invalidate();
      return;
    }
    // Fill, pick and wand flood a region: at most every HEAVY_PREVIEW_MS, and
    // not again for the same voxel and settings.
    const key = `${tool}|${at.plane.fixed.join(",")}|${Math.floor(at.point[0])},${Math.floor(at.point[1])}|${state.revision}|${state.activeId}|${state.wandImageVersion}|${state.wandSmooth}|${JSON.stringify(state.wandOptions)}`;
    if (key === heavy.current.key) return;
    if (heavy.current.timer) return;
    heavy.current.timer = setTimeout(
      () => {
        heavy.current.timer = null;
        const latest = hover.current;
        if (!latest) return;
        heavy.current.key = key;
        const started = performance.now();
        heavyPreview(modeApi.getState().selectedMaskTool, latest);
        heavy.current.slow = performance.now() - started > FRAME_MS;
        // The pointer may have moved on while this waited.
        refresh();
      },
      heavy.current.slow ? SLOW_PREVIEW_MS : HEAVY_PREVIEW_MS,
    );
  };
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;

  // A knob, the active object, a landed image read or another tool changes
  // the preview without the pointer moving. Vanilla subscriptions: no render.
  useEffect(() => {
    const offMask = maskApi.subscribe((state, previous) => {
      if (
        state.brushRadius !== previous.brushRadius ||
        state.protectOthers !== previous.protectOthers ||
        state.activeId !== previous.activeId ||
        state.wandOptions !== previous.wandOptions ||
        state.wandSmooth !== previous.wandSmooth ||
        state.wandImageVersion !== previous.wandImageVersion ||
        (state.revision !== previous.revision && !gesture.current)
      ) {
        refreshRef.current();
      }
    });
    const offMode = modeApi.subscribe((state, previous) => {
      if (state.selectedMaskTool !== previous.selectedMaskTool) {
        heavy.current.key = "";
        refreshRef.current();
      }
    });
    return () => {
      offMask();
      offMode();
    };
  }, [maskApi, modeApi]);

  // ── the gestures ────────────────────────────────────────────────────────

  // Every press ends here, after the handlers below had their chance: a
  // released one keeps its step, a cancelled one is taken back
  // (`platform/input/pressLedger.ts`).
  useEffect(
    () =>
      ledger.onEnd((end) => {
        const open = gesture.current;
        if (!open) return;
        gesture.current = null;
        const state = maskApi.getState();
        const editor = state.editor;
        if (!editor) return;
        if (open.kind === "stroke") {
          if (end.reason === "released") editor.end();
          else editor.cancel();
        } else {
          lassoLine.visible = false;
          lassoFillMesh.visible = false;
          if (end.reason === "released" && open.points.length >= 3) {
            editor.begin("Lasso");
            lassoFill(editor, open.plane, open.points, state);
            editor.end();
          }
        }
        state.settled();
        invalidate();
      }),
    [ledger, maskApi, lassoLine, lassoFillMesh, invalidate],
  );

  const showLasso = (plane: MaskPlane, points: readonly Point2[]) => {
    const frameNow = frameRef.current;
    setLine(lassoLine, toWorld(frameNow, plane, points));
    if (points.length >= 3) {
      const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
      const geometry = new THREE.ShapeGeometry(shape);
      geometry.applyMatrix4(new THREE.Matrix4().makeTranslation(0, 0, latticeZOf(frameNow, plane)));
      geometry.applyMatrix4(frameNow.latticeToWorld);
      lassoFillMesh.geometry.dispose();
      lassoFillMesh.geometry = geometry;
      lassoFillMesh.material.color.setRGB(...labelRgb(maskApi.getState().activeId));
      lassoFillMesh.visible = true;
    }
    invalidate();
  };

  const onPointerDown = (event: ThreeEvent<PointerEvent>) => {
    if (event.button !== 0 || ledger.owner() !== "tool") return;
    const tool = modeApi.getState().maskTool;
    const state = maskApi.getState();
    const editor = state.editor;
    if (!tool || !editor || state.committing) return;
    const at = locate(event);
    if (!at) {
      state.setMessage("Off the image: there is nothing to draw on here.");
      return;
    }
    event.stopPropagation();
    (event.target as Element).setPointerCapture?.(event.pointerId);
    state.setMessage(null);

    switch (tool) {
      case "paint":
      case "erase":
        editor.begin(tool === "paint" ? "Paint" : "Erase");
        strokeSegment(editor, at.plane, at.point, at.point, tool, {
          radius: state.brushRadius,
          activeId: state.activeId,
          protectOthers: state.protectOthers,
        });
        gesture.current = { kind: "stroke", tool, plane: at.plane, last: at.point };
        state.touched();
        hover.current = at;
        refresh();
        return;
      case "lasso":
        preview.hide();
        gesture.current = { kind: "lasso", plane: at.plane, points: [at.point] };
        return;
      case "fill": {
        editor.begin("Fill");
        try {
          const result = fillAt(editor, at.plane, at.point, state.activeId);
          if (result.truncated) {
            editor.cancel();
            state.setMessage("That region is open, so a fill would run on across the image — close it with paint first.");
          } else {
            editor.end();
          }
        } catch (reason) {
          // Never leave the edit open: the next stroke would land in it.
          editor.cancel();
          console.error("[maskDesign] fill failed", reason);
          state.setMessage("The fill could not be done here.");
        }
        state.settled();
        return;
      }
      case "wand": {
        const result = wandAt(at);
        if (!result) {
          state.setMessage("Reading the image under the wand — click again in a moment.");
          return;
        }
        editor.begin("Wand");
        wandWrite(editor, at.plane, result.region, result.field, result.image.plan.placement, state);
        editor.end();
        if (reachesOpenEdge(result.image.plan, result.region)) {
          state.setMessage("The region reaches the edge of what was read around the click; it may go on past it.");
        }
        state.settled();
        return;
      }
      case "pick": {
        const id = pickAt(editor, at.plane, at.point);
        if (id === 0) state.setMessage("Background — no object there to pick.");
        else state.setActiveId(id);
        return;
      }
    }
  };

  const onPointerMove = (event: ThreeEvent<PointerEvent>) => {
    const at = locate(event);
    hover.current = at;
    const open = gesture.current;
    if (open && at && samePlane(open.plane, at.plane)) {
      event.stopPropagation();
      const state = maskApi.getState();
      const editor = state.editor;
      if (!editor) return;
      if (open.kind === "stroke") {
        strokeSegment(editor, open.plane, open.last, at.point, open.tool, {
          radius: state.brushRadius,
          activeId: state.activeId,
          protectOthers: state.protectOthers,
        });
        open.last = at.point;
        state.touched();
      } else {
        const last = open.points[open.points.length - 1];
        if (Math.hypot(at.point[0] - last[0], at.point[1] - last[1]) >= 0.5) {
          open.points.push(at.point);
          showLasso(open.plane, open.points);
        }
        return;
      }
    }
    refresh();
  };

  return (
    <group>
      {/* Invisible, and still raycast: `Mesh.raycast` never reads
          `material.visible`. A unit quad placed per frame under the camera
          (`placeFlatCapture`); the point always comes from the ray. */}
      <mesh
        ref={captureRef}
        position={[0, 0, 0.01]}
        scale={CAPTURE_MIN_SPAN}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(event) => {
          if (gesture.current) (event.target as Element).releasePointerCapture?.(event.pointerId);
        }}
        onPointerLeave={() => {
          hover.current = null;
          refresh();
        }}
      >
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial visible={false} />
      </mesh>
      <primitive object={preview.mesh} />
      <primitive object={lassoFillMesh} />
      <primitive object={ringDark} />
      <primitive object={ringLight} />
      <primitive object={lassoLine} />
    </group>
  );
};
