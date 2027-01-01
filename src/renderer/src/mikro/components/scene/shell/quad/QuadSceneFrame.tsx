import { useMemo, useState, type ReactNode } from "react";
import { useStore } from "zustand";
import { Crosshair, Maximize2, Minimize2 } from "lucide-react";
import { useTheme } from "@/core/settings/theme/ThemeProvider";
import { cn } from "@/core/util/utils";
import { VIEW_PLANES, viewTriple, type ViewPlane } from "@/core/data/scene/coords/viewAxes";
import { MaskDesignStoreContext, useMaskDesignStoreApi } from "../../features/maskDesign/store/maskDesignStore";
import { ProbeChannelValues, useProbedLayer } from "../../features/probe/ProbeChannelValues";
import type { ProbeResult } from "../../platform/probe/probeTypes";
import { useModeStore, useModeStoreApi } from "../../platform/stores/modeStore";
import { useSceneScopeStatus, SceneGuard } from "../../platform/stores/sceneScope";
import { useSceneStore, useSceneStoreApi } from "../../platform/stores/sceneStore";
import { useViewerStore, useViewerStoreApi } from "../../platform/stores/viewerStore";
import { SceneDock } from "../SceneDock";
import { VIEWPORT_ATTRIBUTE } from "../../platform/input/sceneKeys";
import { SceneProvider } from "../SceneProvider";
import { ZSliderPanel } from "../chrome/ZSliderPanel";
import { QuadFollowerLink } from "./QuadFollowerLink";
import { QuadFollowerMirror } from "./QuadFollowerMirror";
import { QUAD_SLICE_BUDGET_SHARE, QuadPrimaryLink } from "./QuadPrimaryLink";
import { SceneHudSlotContext } from "./sceneLayoutContext";
import {
  QuadLinkContext,
  WORLD_AXIS_COLORS,
  createQuadLinkStore,
  useQuadLink,
  type QuadLinkValue,
  type QuadPanelId,
} from "./quadLink";

/**
 * Neuroglancer's arrangement: XY top-left, XZ top-right, 3D bottom-left, YZ
 * bottom-right. Grid AREAS, not DOM order, place the cells, so the 3D cell can
 * keep its place in the tree (see `QuadSceneFrame`).
 */
const AREAS: Record<QuadPanelId, string> = { XY: "xy", XZ: "xz", "3D": "td", YZ: "yz" };
const SLICE_PLANES: readonly ViewPlane[] = ["XY", "XZ", "YZ"];

/**
 * How a slice panel's viewport is drawn: the scope-specific viewport, handed
 * in by `SceneViewport` (which renders this frame), so the frame needs no
 * import of the viewport and the viewport stays the one place that knows its
 * own variants.
 */
export type QuadPanelViewport = (props: { panel: ViewPlane; inCanvas: ReactNode; children: ReactNode }) => ReactNode;

/**
 * The quad view's layout, around the page's own viewport.
 *
 * `children` is the 3D panel — the page's scope, its canvas and its chrome —
 * and it sits in the SAME keyed cell, under the same parents, whether the
 * quad is up or not: turning the quad on or off never remounts its canvas (a
 * new WebGPU device and every brick pool rebuilt). The link's provider is
 * therefore always mounted, empty while the quad is down. The three slice
 * panels are scopes of their own (`SceneProvider` with a fixed view, pinned
 * to 2D), mounted beside it only while `enabled`.
 *
 * Must render under the page's `SceneGuard`: it reads the page scope's stores.
 */
export const QuadSceneFrame = ({
  enabled,
  onLeave,
  panelViewport,
  children,
}: {
  enabled: boolean;
  onLeave: () => void;
  panelViewport: QuadPanelViewport;
  children: ReactNode;
}) => {
  const sceneStore = useSceneStoreApi();
  const viewerStore = useViewerStoreApi();
  const modeStore = useModeStoreApi();
  const maskDesignStore = useMaskDesignStoreApi();
  const [link] = useState(createQuadLinkStore);
  const value = useMemo<QuadLinkValue>(
    () => ({ link, primary: { sceneStore, viewerStore, modeStore, maskDesignStore } }),
    [link, sceneStore, viewerStore, modeStore, maskDesignStore],
  );
  const maximized = useStore(link, (state) => state.maximized);
  const [hudSlot, setHudSlot] = useState<HTMLElement | null>(null);
  // Light theme: the panels are see-through (SceneViewport), with no frame or divider of their own.
  const light = useTheme().resolvedTheme === "light";

  return (
    <div
      {...{ [VIEWPORT_ATTRIBUTE]: "" }}
      className={cn(
        "relative h-full w-full",
        enabled &&
          "grid grid-cols-2 grid-rows-2 gap-1 overflow-hidden rounded-lg [grid-template-areas:'xy_xz'_'td_yz']",
        enabled && !light && "bg-black",
      )}
    >
      <QuadLinkContext.Provider value={value}>
        {enabled ? (
          <QuadSlicePanels key="slices" onLeave={onLeave} panelViewport={panelViewport} maximized={maximized} />
        ) : null}
        <SceneHudSlotContext.Provider value={enabled ? hudSlot : null}>
          <QuadCell key="primary" panel="3D" quad={enabled} maximized={maximized}>
            {children}
          </QuadCell>
        </SceneHudSlotContext.Provider>
        {/* The page viewport's bottom bar, over all four panels (and over a
            maximised one). `dark`: the viewport's own scope ends at its cell. */}
        {enabled && (
          <div
            key="hud"
            ref={setHudSlot}
            className={cn("pointer-events-none absolute inset-0 z-30 text-foreground", !light && "dark")}
          />
        )}
      </QuadLinkContext.Provider>
    </div>
  );
};

/** The quad's own pieces: the 3D scope's link and the three slice panels. */
const QuadSlicePanels = ({
  onLeave,
  panelViewport,
  maximized,
}: {
  onLeave: () => void;
  panelViewport: QuadPanelViewport;
  maximized: QuadPanelId | null;
}) => (
  <>
    <QuadPrimaryLink onLeave={onLeave} />
    {SLICE_PLANES.map((plane) => (
      <QuadCell key={plane} panel={plane} quad maximized={maximized}>
        <QuadSlicePanel plane={plane} panelViewport={panelViewport} />
      </QuadCell>
    ))}
  </>
);

/**
 * One grid cell, or the whole frame while its panel is maximised. Outside the
 * quad (the 3D cell only) it is a plain full-size box: same element, so its
 * content keeps its place in the tree.
 */
const QuadCell = ({
  panel,
  quad,
  maximized,
  children,
}: {
  panel: QuadPanelId;
  quad: boolean;
  maximized: QuadPanelId | null;
  children: ReactNode;
}) => (
  <div
    className={cn(
      quad ? "relative min-h-0 min-w-0" : "h-full w-full",
      quad && maximized === panel && "absolute inset-0 z-20",
    )}
    style={quad ? { gridArea: AREAS[panel] } : undefined}
  >
    {children}
    {quad && <QuadPanelLabel panel={panel} />}
  </div>
);

/** The panel's name in its axes' colours, and the maximise toggle. */
const QuadPanelLabel = ({ panel }: { panel: QuadPanelId }) => {
  const { link } = useQuadLink();
  const maximized = useStore(link, (state) => state.maximized === panel);
  // The page scope's world names the axes ("x", "y", "z", or whatever the
  // scene's coordinate system calls them).
  const world = useSceneStore((state) => state.transformContext.worldCoordinateSystem);
  const names =
    panel === "3D" ? null : viewTriple(world ?? undefined, VIEW_PLANES[panel]).slice(0, 2);
  return (
    // Top-RIGHT: the page's title card owns the frame's top-left corner, which
    // is the XY panel's. The slice Z slider docks at the right edge's middle.
    <div className="pointer-events-none absolute right-2 top-2 z-30 flex items-center gap-1.5">
      <span className="rounded bg-background/60 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-foreground/80 backdrop-blur-sm">
        {panel === "3D" || !names
          ? "3D"
          : names.map((name, index) => (
              <span key={index} style={{ color: WORLD_AXIS_COLORS[VIEW_PLANES[panel][index]] }}>
                {(name ?? "xyz"[VIEW_PLANES[panel][index]]).toUpperCase()}
              </span>
            ))}
      </span>
      {panel === "3D" && <QuadCrosshairToggle />}
      <button
        type="button"
        aria-label={maximized ? "Back to four panels" : "Maximise this panel"}
        title={maximized ? "Back to four panels" : "Maximise this panel"}
        className="pointer-events-auto rounded bg-background/60 p-0.5 text-foreground/60 backdrop-blur-sm hover:text-foreground"
        onClick={() => link.getState().setMaximized(maximized ? null : panel)}
      >
        {maximized ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
      </button>
    </div>
  );
};

/** Shows or hides the cursor in all four panels; on the 3D panel's label, once. */
const QuadCrosshairToggle = () => {
  const { link } = useQuadLink();
  const shown = useStore(link, (state) => state.crosshair);
  const title = shown ? "Hide the crosshair" : "Show the crosshair";
  return (
    <button
      type="button"
      aria-label={title}
      aria-pressed={shown}
      title={title}
      className={cn(
        "pointer-events-auto rounded bg-background/60 p-0.5 backdrop-blur-sm hover:text-foreground",
        shown ? "text-foreground/80" : "text-foreground/30",
      )}
      onClick={() => link.getState().setCrosshair(!shown)}
    >
      <Crosshair className="h-3 w-3" />
    </button>
  );
};

/**
 * A slice panel: its own scope of the page's scene, looking in one plane,
 * pinned to 2D and to its share of the GPU budget, kept looking like the 3D
 * scope by the mirror and linked to the others through the cursor.
 *
 * One store is not its own: the mask designer's is the page scope's, provided
 * again below the panel's provider. A mask session is voxels on the dataset's
 * grid, whatever the view, so each panel draws and paints its own plane of
 * the one session (`features/maskDesign/ui/MaskDesignSession.tsx`), and the
 * toolbar, the staging card and the commit stay the page's.
 */
const QuadSlicePanel = ({ plane, panelViewport }: { plane: ViewPlane; panelViewport: QuadPanelViewport }) => {
  // The scene as the page's scope draws it, staged layers included: a layer
  // staged in the 3D panel draws in the slices too.
  const status = useSceneScopeStatus();
  const { primary } = useQuadLink();
  return (
    <SceneProvider
      scene={status.scene}
      viewAxes={VIEW_PLANES[plane]}
      displayMode="2D"
      gpuBudgetShare={QUAD_SLICE_BUDGET_SHARE}
      brandTheme={false}
    >
      <SceneGuard>
        <QuadFollowerMirror />
        <QuadProbeReadout />
      </SceneGuard>
      <MaskDesignStoreContext.Provider value={primary.maskDesignStore}>
        {panelViewport({
          panel: plane,
          inCanvas: <QuadFollowerLink panel={plane} />,
          children: (
            <SceneDock side="right">
              <ZSliderPanel accent={WORLD_AXIS_COLORS[VIEW_PLANES[plane][2]]} />
            </SceneDock>
          ),
        })}
      </MaskDesignStoreContext.Provider>
    </SceneProvider>
  );
};

/**
 * What a probe in a slice panel reads, in the panel: the page's Inspect tab is
 * bound to the 3D scope and cannot see a slice scope's readings.
 */
const QuadProbeReadout = () => {
  const probing = useModeStore((state) => state.interactionMode === "PROBE");
  const readout = useViewerStore((state) => state.probeReadout);
  const readings = useViewerStore((state) => state.probeInfo);
  if (!probing || !readout) return null;
  const rows: readonly ProbeResult[] = readout.strategy === "mesh" ? [readout] : readings;
  if (rows.length === 0) return null;
  return (
    <div className="pointer-events-none absolute bottom-2 left-2 z-30 max-h-[45%] max-w-[60%] overflow-hidden rounded-md bg-background/70 px-2 py-1.5 text-[10px] backdrop-blur-sm">
      {rows.map((reading) => (
        <QuadProbeRow key={reading.layerId} reading={reading} />
      ))}
    </div>
  );
};

const QuadProbeRow = ({ reading }: { reading: ProbeResult }) => {
  const layer = useProbedLayer(reading.layerId);
  return <ProbeChannelValues probe={reading} layer={layer} />;
};
