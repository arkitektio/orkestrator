import { useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { useStore } from "zustand";
import { EXCLUDE_FROM_CAPTURE } from "@/core/data/scene/capture/captureVisibility";
import type { ViewAxes } from "@/core/data/scene/coords/viewAxes";
import { MaskDraftThroughPoint } from "../../features/maskDesign/ui/MaskDesignSession";
import { computeSceneWorldBox } from "../../platform/camera/sceneFit";
import { PreviewLine, type PreviewLineHandle } from "../../platform/draw/PreviewLine";
import { layersPlanKey } from "../../platform/model/layerPlanKey";
import { useModeStore, useModeStoreApi } from "../../platform/stores/modeStore";
import { useSceneStore, useSceneStoreApi } from "../../platform/stores/sceneStore";
import { useViewerStoreApi } from "../../platform/stores/viewerStore";
import { WORLD_AXIS_COLORS, cursorToPanel, panelToCursor, useQuadLink } from "./quadLink";

/**
 * The 3D scope's share of the device's brick-atlas budget while it is a quad
 * panel. The slice panels' slab pools hold one plane each and take the rest
 * (`QUAD_SLICE_BUDGET_SHARE`); together they stay inside one budget.
 */
export const QUAD_PRIMARY_BUDGET_SHARE = 0.55;
export const QUAD_SLICE_BUDGET_SHARE = 0.15;

const viewOf = (state: { transformContext: { viewAxes?: unknown } }) =>
  (state.transformContext.viewAxes ?? null) as ViewAxes | null;

/**
 * The 3D scope's half of the quad link, outside the canvas (it touches no
 * three object):
 *
 * - seeds the cursor at the middle of the scene, so the slice panels open on
 *   its centre planes;
 * - a probe point pinned in 3D (a Probe click) moves the cursor there, so the
 *   three slices go through what was just clicked;
 * - holds the scope in 3D and at its budget share while the quad is up, and
 *   leaves the quad when the scope is switched to 2D by other means (a key);
 * - says the slice panels are there (`modeStore.flatPanels`).
 */
export const QuadPrimaryLink = ({ onLeave }: { onLeave: () => void }) => {
  const { link } = useQuadLink();
  const sceneApi = useSceneStoreApi();
  const viewerApi = useViewerStoreApi();
  const modeApi = useModeStoreApi();
  const displayMode = useModeStore((state) => state.displayMode);
  const layersKey = useSceneStore((state) => layersPlanKey(state.layers));

  // In 3D for the quad's life; a later switch from 3D to 2D is a request to
  // leave. Compared against the previous value rather than latched on a first
  // run, so StrictMode's second effect pass (same closure, still "2D") cannot
  // read the quad's own entry as an exit.
  const previousMode = useRef<typeof displayMode | null>(null);
  useEffect(() => {
    const was = previousMode.current;
    previousMode.current = displayMode;
    if (was === null) {
      if (displayMode !== "3D") modeApi.getState().setDisplayMode("3D");
      return;
    }
    if (was === "3D" && displayMode === "2D") onLeave();
  }, [displayMode, modeApi, onLeave]);

  // The share rebuilds the 3D scope's pools both ways (`rebuildPoolsForBudget`).
  useEffect(() => {
    const viewer = viewerApi.getState();
    viewer.setGpuBudgetShare(QUAD_PRIMARY_BUDGET_SHARE);
    return () => viewerApi.getState().setGpuBudgetShare(1);
  }, [viewerApi]);

  // Flat panels are up: a plane tool (the mask designer) starts without
  // sending this scope to 2D, which would read as leaving the quad.
  useEffect(() => {
    modeApi.getState().setFlatPanels(true);
    return () => modeApi.getState().setFlatPanels(false);
  }, [modeApi]);

  // The link outlives the quad (it is the frame's, kept so the cursor and the
  // zoom survive a round trip); a maximised panel does not.
  useEffect(() => () => link.getState().setMaximized(null), [link]);

  // The scene's middle, once its extent is known.
  useEffect(() => {
    if (link.getState().cursor) return;
    const scene = sceneApi.getState();
    const box = computeSceneWorldBox(scene.layers);
    if (!box || box.isEmpty()) return;
    const centre = box.getCenter(box.min.clone());
    link.getState().setCursor(panelToCursor([centre.x, centre.y, centre.z], viewOf(scene), scene.displayRemap), "3D");
    // The key STANDS FOR the layers read via getState().
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [link, sceneApi, layersKey]);

  // A pinned probe point moves the cursor.
  useEffect(
    () =>
      viewerApi.subscribe((state, previous) => {
        if (state.probePointSerial === previous.probePointSerial) return;
        const point = state.probePoints[state.probePoints.length - 1];
        const world = point?.probe.worldPos;
        if (!world) return;
        const scene = sceneApi.getState();
        link.getState().setCursor(panelToCursor(world, viewOf(scene), scene.displayRemap), "3D");
      }),
    [link, sceneApi, viewerApi],
  );

  return null;
};

/**
 * Where the three slice panels cut the volume, drawn in the 3D view: each
 * plane's outline across the scene box, in the colour of its normal axis, and
 * the three axis lines through the cursor. Inside the 3D canvas (`inCanvas`).
 */
export const QuadPrimaryGuides = () => {
  const { link } = useQuadLink();
  const sceneApi = useSceneStoreApi();
  const invalidate = useThree((state) => state.invalidate);
  const layersKey = useSceneStore((state) => layersPlanKey(state.layers));
  const box = useMemo(
    () => computeSceneWorldBox(sceneApi.getState().layers),
    // The key STANDS FOR the layers array read via getState().
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [layersKey, sceneApi],
  );
  const planeRefs = [
    useRef<PreviewLineHandle | null>(null),
    useRef<PreviewLineHandle | null>(null),
    useRef<PreviewLineHandle | null>(null),
  ];
  const axisRefs = [
    useRef<PreviewLineHandle | null>(null),
    useRef<PreviewLineHandle | null>(null),
    useRef<PreviewLineHandle | null>(null),
  ];

  // Which WORLD slot each three-space slot shows: the scope's view.
  const view = useSceneStore((state) => viewOf(state));
  const worldSlotOf = (screen: number): number => (view ?? [0, 1, 2])[screen];

  useEffect(() => {
    const draw = () => {
      const { cursor } = link.getState();
      if (!cursor || !box) {
        planeRefs.forEach((ref) => ref.current?.clear());
        axisRefs.forEach((ref) => ref.current?.clear());
        return;
      }
      const scene = sceneApi.getState();
      const point = cursorToPanel(cursor, viewOf(scene), scene.displayRemap);
      const min = [box.min.x, box.min.y, box.min.z];
      const max = [box.max.x, box.max.y, box.max.z];
      for (let normal = 0; normal < 3; normal++) {
        // The plane through the cursor with `normal` held: a rectangle over
        // the box in the other two slots.
        const [a, b] = [0, 1, 2].filter((slot) => slot !== normal);
        const corner = (ua: number, ub: number): [number, number, number] => {
          const out: [number, number, number] = [0, 0, 0];
          out[normal] = point[normal];
          out[a] = ua;
          out[b] = ub;
          return out;
        };
        planeRefs[normal].current?.setPoints([
          corner(min[a], min[b]),
          corner(max[a], min[b]),
          corner(max[a], max[b]),
          corner(min[a], max[b]),
          corner(min[a], min[b]),
        ]);
        const pad = (max[normal] - min[normal]) * 0.05 + 1e-3;
        const from: [number, number, number] = [point[0], point[1], point[2]];
        const to: [number, number, number] = [point[0], point[1], point[2]];
        from[normal] = min[normal] - pad;
        to[normal] = max[normal] + pad;
        axisRefs[normal].current?.setPoints([from, to]);
      }
      invalidate();
    };
    draw();
    return link.subscribe((state, previous) => {
      if (state.cursor !== previous.cursor) draw();
    });
    // The refs are stable for the component's life.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [link, box, sceneApi, invalidate, view]);

  const shown = useStore(link, (state) => state.crosshair);
  useEffect(() => invalidate(), [shown, invalidate]);

  return (
    <group visible={shown} userData={{ [EXCLUDE_FROM_CAPTURE]: true }}>
      {[0, 1, 2].map((slot) => (
        <PreviewLine
          key={`plane-${slot}`}
          ref={planeRefs[slot]}
          color={WORLD_AXIS_COLORS[worldSlotOf(slot)]}
          lineWidth={1.5}
          renderOrder={8}
        />
      ))}
      {[0, 1, 2].map((slot) => (
        <PreviewLine
          key={`axis-${slot}`}
          ref={axisRefs[slot]}
          color={WORLD_AXIS_COLORS[worldSlotOf(slot)]}
          lineWidth={1}
          dashed
          renderOrder={8}
        />
      ))}
    </group>
  );
};

/**
 * The mask being drawn in the slice panels, in the 3D view: the draft on the
 * three planes through the cursor. Inside the 3D canvas (`inCanvas`).
 */
export const QuadPrimaryMaskDraft = () => {
  const { link } = useQuadLink();
  const cursor = useStore(link, (state) => state.cursor);
  const view = useSceneStore((state) => viewOf(state));
  const remap = useSceneStore((state) => state.displayRemap);
  const point = useMemo(() => (cursor ? cursorToPanel(cursor, view, remap) : null), [cursor, view, remap]);
  return <MaskDraftThroughPoint point={point} />;
};
