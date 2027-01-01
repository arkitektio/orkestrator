import {
  Canvas,
  events as createPointerEvents,
  useStore as useThreeStore,
  useThree,
} from "@react-three/fiber";
import { SceneResultSink } from "../features/results/SceneResultSink";
import { useTabVisible } from "@/core/tabs/TabVisibilityContext";
import { useKeepTabLive } from "@/core/tabs/keepLive";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { LongCommitProfiler } from "../platform/perf/commitProfiler";
import {
  createWebGPURendererFactory,
  type DeviceLostInfo,
} from "@/core/data/scene/gpu/createWebGPURenderer";
import { Button } from "@/core/ui/button";
import * as THREE from "three";
import { PerfFrameProbe } from "../platform/perf/PerfFrameProbe";
import { ScaleBar } from "./chrome/ScaleBar";
import { ChannelLegend } from "./chrome/ChannelLegend";
import { DepthCodeLegend } from "./chrome/DepthCodeLegend";
import { ScaleGrid } from "./chrome/ScaleGrid";
import { SceneDock } from "./SceneDock";
import { SceneGuard, useSceneScopeStatus } from "./SceneProvider";
import { ThreeDScene } from "./ThreeDScene";
import { SceneCanvasRuntime, SceneDataRuntime } from "./SceneRuntime";
import { TwoDScene } from "./TwoDScene";
import { AnimationPlayer } from "../features/animation/AnimationPlayer";
import { CameraController } from "../platform/camera/CameraController";
import { CanvasSync } from "../platform/camera/CanvasSync";
import { LinePickTuning } from "../platform/draw/LinePickTuning";
import { SceneProbeMenu } from "./SceneProbeMenu";
import { InitialCameraFit } from "../platform/camera/InitialCameraFit";
import { QualityAdapter } from "../platform/quality/QualityAdapter";
import { KeyboardLayerVisibility } from "./keyboard/KeyboardLayerVisibility";
import { KeyboardModeController } from "./keyboard/KeyboardModeController";
import { KeyboardSceneNavigation } from "./keyboard/KeyboardSceneNavigation";
import { ModeCompatGuard } from "./keyboard/ModeCompatGuard";
import { SceneAxis } from "./chrome/SceneAxis";
import { ImageBacking } from "./chrome/ImageBacking";
import { useTheme } from "@/core/settings/theme/ThemeProvider";
import { cn } from "@/core/util/utils";
import { AttributeProbeTracker } from "../features/probe/AttributeProbeTracker";
import { ProbePointPinner } from "../features/probe/ProbePointPinner";
import { ProbeReadoutSettler } from "../features/probe/ProbeReadoutSettler";
import { coldOpenTimeline } from "../platform/perf/coldOpenTimeline";
import { BrickResidencyOverlay } from "../features/bricks/BrickResidencyOverlay";
import { SceneModeControls } from "./chrome/SceneModeControls";
import { SceneShortcuts } from "./keyboard/SceneShortcuts";
import { CenterLodReadout } from "../features/bricks/CenterLodReadout";
import { DrawSizeReadout } from "../features/annotations/DrawSizeReadout";
import { AnnotationToolbar } from "../features/annotations/AnnotationToolbar";
import { MeshDesignToolbar } from "../features/meshDesign/ui/MeshDesignToolbar";
import { MaskDesignHost, MaskDesignToolbar } from "../features/maskDesign/ui/MaskDesignToolbar";
import { SceneScreenshot } from "./chrome/SceneScreenshot";
import { SceneAutoSnapshot } from "../features/animation/useAutoSnapshot";
import { CanvasHueProbe } from "./theme/CanvasHueProbe";
import { DebugPanel } from "../features/debug/DebugPanel";
import { DEBUG_SECTIONS } from "./debugRegistry";
import { DimSliderPanel } from "./chrome/DimSliderPanel";
import { StaleProbeReconciler } from "../features/probe/StaleProbeReconciler";
import { RoiDeleteKeybinding } from "../features/annotations/RoiDeleteKeybinding";
import { AnnotationHoverCard } from "../features/annotations/hover/AnnotationHoverCard";
import { MeshFloat } from "../features/meshes/MeshFloat";
import { LayerCardSlotContext } from "../platform/layerui/layerCardSlot";
import { SingleLayerCard } from "./layerPanel/SingleLayerCard";
import { ZSliderPanel } from "./chrome/ZSliderPanel";
import { WebGPUUnavailableError } from "@/core/data/scene/gpu/webgpuSupport";
import { useModeStore } from "../platform/stores/modeStore";
import { useViewerStore } from "../platform/stores/viewerStore";
import { CropBoxGesture } from "../features/crop/CropBoxGesture";
import { CropOrbitPivot } from "../features/crop/CropOrbitPivot";
import { ScrollGestureNavigation } from "../platform/camera/ScrollGestureNavigation";
import { PressLedgerDriver } from "./pointer/PressLedgerDriver";
import { usePressLedger, useViewportRef } from "../platform/input/sceneInput";
import { VIEWPORT_ATTRIBUTE } from "../platform/input/sceneKeys";
import { CropChip } from "../features/crop/CropChip";
import { LoadingClickChip } from "../features/probe/LoadingClickChip";
import { ProbeFloat } from "../features/probe/menu/ProbeFloat";
import { useSceneLayout, useSetSceneLayout } from "../platform/stores/sceneLayout";
import { QuadSceneFrame, type QuadPanelViewport } from "./quad/QuadSceneFrame";
import { QuadPrimaryGuides, QuadPrimaryMaskDraft } from "./quad/QuadPrimaryLink";
import { SceneLayoutContext, useSceneHudSlot, type SceneLayoutControl } from "./quad/sceneLayoutContext";
import { useSceneStore } from "../platform/stores/sceneStore";
import { sceneHasVolume } from "../platform/coords/worldTransform";

/**
 * R3F's default event manager raycasts the ENTIRE interaction set for every
 * DOM event it handles EXCEPT pointermove (see `pointerMoveGates` below for
 * that one exception) — including plain `wheel`, which nothing in this scene
 * subscribes to (no R3F `onWheel` props in the scene tree). Trackpad zoom
 * fires 60–120 wheel events/s, and because wheel is unfiltered each raycast
 * walks every Line2 annotation outline segment-by-segment — pure per-tick
 * main-thread waste, concurrent with the zoom itself. Dropping the handler
 * here removes the DOM wheel listener entirely; OrbitControls zooms through
 * its own listener and is unaffected.
 */
/**
 * Per-canvas gate for suppressing pointermove raycasts while the CAMERA is
 * navigating: a pan/orbit drag produces 60–120 pointermoves/s and each one
 * runs a raycast, concurrently with the gesture.
 *
 * NOTE the scope, which is narrower than the wheel case above and was once
 * documented wrongly here. R3F filters the *pointermove* interaction set to
 * objects carrying a pointer-move-family handler (`filterPointerEvents`). What
 * this gate saves is those layers' raycasts during a drag: the fabriks
 * `BatchedMesh`, which three walks per mounted instance, and the annotations
 * while hover has them armed (`annotationHoverEnabled`). A bare hover is NOT
 * gated: every move raycasts them, which is why they pick through an index
 * (`platform/draw/linePicking.ts`). Click-class events are NOT filtered that
 * way, which is why the layers gate their `onClick` / `onPointerDown` props too
 * (`platform/probe/probeGating.ts`).
 *
 * The gate asks the press ledger WHOSE the press in flight is
 * (`platform/input/pressLedger.ts`), so it covers exactly the camera's drags
 * — left as the hand, middle, right — and never a tool's. It used to read
 * `viewStore.cameraMoving` instead, which is about the camera and not about
 * the press: a tool drag begun while the view was still settling (straight
 * after a zoom or a pan, or during a damped coast) lost its first moves, so
 * it never crossed the drag threshold and the press read as a click.
 * Registered by `PointerMoveGate` below, keyed by the R3F root store so
 * multiple mounted canvases stay independent.
 */
const pointerMoveGates = new WeakMap<object, () => boolean>();

const sceneEvents: typeof createPointerEvents = (store) => {
  const manager = createPointerEvents(store);
  delete (manager.handlers as Partial<Record<"onWheel", unknown>> | undefined)?.onWheel;
  const handlers = manager.handlers as
    | Partial<Record<"onPointerMove", (event: PointerEvent) => void>>
    | undefined;
  const originalMove = handlers?.onPointerMove;
  if (handlers && originalMove) {
    handlers.onPointerMove = (event: PointerEvent) => {
      if (event.buttons !== 0 && (pointerMoveGates.get(store)?.() ?? false)) return;
      originalMove(event);
    };
  }
  return manager;
};

/** Registers this canvas's camera-motion gate (see pointerMoveGates). */
const PointerMoveGate = () => {
  const store = useThreeStore();
  const ledger = usePressLedger();
  useEffect(() => {
    pointerMoveGates.set(store, () => ledger.current()?.owner === "camera");
    return () => void pointerMoveGates.delete(store);
  }, [store, ledger]);
  return null;
};

/**
 * The tone-mapping half of the CINEMATIC <-> SCIENTIFIC preset.
 *
 * The scene was ACES-graded by accident until this existed: nothing in the
 * tree ever set `toneMapping`, so R3F's default (`ACESFilmicToneMapping`)
 * applied. The brick materials pin `material.toneMapped = false`, but that
 * flag is a documented NO-OP on the WebGPU backend — it is read only by
 * WebGLRenderer/WebGLPrograms, while the WebGPU output transform runs as a
 * separate full-screen pass. See the note beside `commonMaterialSettings` in
 * `features/bricks/gpu/brickNodeMaterials.ts`.
 *
 * SCIENTIFIC is `NoToneMapping`: a channel's screen value is its transfer
 * output, unfiltered. Note the honest limit — the brick materials blend
 * ADDITIVELY, so a multi-channel sum above 1.0 hard-clips here where ACES
 * would have rolled it off monotonically. That is deliberate: ACES does not
 * fix oversaturation, it HIDES it, and a clipping composite is something the
 * user should see and fix with per-channel opacity or clim.
 *
 * `outputColorSpace` is deliberately NOT touched — sRGB encoding is display
 * transfer, not grading, and `SceneScreenshot` reads it for capture.
 *
 * Cost: `NodeLibrary.getOutputCacheKey()` keys ONLY the output pass on
 * `renderer.toneMapping`, so flipping this recompiles one full-screen quad and
 * leaves every brick pipeline alone.
 */
const ToneMappingSync = () => {
  const cinematic = useModeStore((s) => s.cinematic);
  const gl = useThree((state) => state.gl);
  const invalidate = useThree((state) => state.invalidate);

  useEffect(() => {
    gl.toneMapping = cinematic ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
    invalidate();
  }, [cinematic, gl, invalidate]);

  return null;
};

/**
 * Draw the first frame after a tab comes back on screen.
 *
 * With `frameloop="never"` while hidden, nothing has been scheduled; on
 * refocus the canvas would otherwise sit on its last frame until something
 * else invalidates it.
 */
const TabVisibilitySync = () => {
  const visible = useTabVisible();
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => {
    if (visible) invalidate();
  }, [visible, invalidate]);
  return null;
};

const SceneWrapper = ({ children }: { children: ReactNode }) => {
  // A lost device (driver reset, GPU switch, sleep/wake) cannot be revived:
  // three latches `_isDeviceLost` and every later render is a silent no-op.
  // Recovery is a new device — a remount of the Canvas under a new key.
  // BrickSystemProvider rebinds the brick manager to the new renderer
  // (detach disposes the old pools, attach rebuilds and refetches).
  const [deviceLost, setDeviceLost] = useState<DeviceLostInfo | null>(null);
  const [canvasGeneration, setCanvasGeneration] = useState(0);
  /**
   * The WebGPU renderer, via the shared factory — the fallback-nulling,
   * timestamp parking and drei anisotropy shim live there, shared with
   * elektro. Memoized so r3f sees one stable `gl` prop per wrapper.
   */
  const rendererFactory = useMemo(
    () =>
      createWebGPURendererFactory({
        label: "scene",
        // The device is live: everything before this was pre-GPU cold open.
        onInitialized: () => coldOpenTimeline.stamp("canvasMount"),
        onDeviceLost: setDeviceLost,
      }),
    [],
  );
  // A tab that is mounted but not on screen must not schedule frames. In
  // demand mode a scene at rest already draws nothing; "never" also stops the
  // odd frame a chunk arriving in the background would otherwise trigger.
  const visible = useTabVisible();
  // A frozen tab would drop the GPU context and its uploads: stay live hidden.
  useKeepTabLive();
  // `select-none` on the canvas surface stops a drag (pan / ROI draw / probe)
  // from ever turning into a text selection. Overlays keep normal selection.
  //
  // Renderer: three's WebGPURenderer (async init via R3F v9's gl factory).
  // WebGPU is required — SceneProvider gates on assertWebGPUSupported() before
  // this ever mounts. On macOS this is native Metal, which is what kills the
  // ANGLE texSubImage3D upload stalls (P19).
  return (
    <>
      <Canvas
        key={canvasGeneration}
        className="select-none [-webkit-user-select:none]"
        frameloop={visible && !deviceLost ? "demand" : "never"}
        events={sceneEvents}
        gl={rendererFactory}>
        {children}
      </Canvas>
      {deviceLost && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-background/70 px-8 text-center text-sm text-foreground/80">
          <div>
            The GPU device was lost ({deviceLost.reason ?? "unknown reason"}): {deviceLost.message}
          </div>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setDeviceLost(null);
              setCanvasGeneration((generation) => generation + 1);
            }}
          >
            Reload view
          </Button>
        </div>
      )}
    </>
  );
};

const SceneModeContent = () => {
  const displayMode = useModeStore((state) => state.displayMode);

  return displayMode === "2D" ? <TwoDScene /> : <ThreeDScene />;
};

/**
 * The scene's `backgroundColor` as an inline style, or nothing at all.
 *
 * Null means "the viewer keeps its own", so it must fall through to the
 * `bg-background` class rather than resolve to a colour here. Components are RGBA in
 * 0..1 (the schema's own convention, as on `SceneSnapshot.majorColor`); alpha
 * is optional and defaults to opaque. The Canvas itself stays transparent, so
 * this div showing through IS the background.
 */
const backgroundStyle = (
  color: readonly number[] | null | undefined,
): { backgroundColor: string } | undefined => {
  if (!color || color.length < 3) return undefined;
  const [r, g, b, a = 1] = color;
  const channel = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255);
  return { backgroundColor: `rgba(${channel(r)}, ${channel(g)}, ${channel(b)}, ${a})` };
};

/**
 * Mount-gate for debug consumers. The DebugPanel and BrickResidencyOverlay
 * subscribe to streaming-cadence state (`residencyVersion`, `nodePlans`); when
 * mounted with debug off they still re-render (to null) on every bump. Gating
 * the MOUNT here means those subscriptions don't exist at all outside debug.
 */
const WhenDebug = ({ children }: { children: ReactNode }) => {
  const debug = useViewerStore((s) => s.debug);
  return debug ? <>{children}</> : null;
};

/**
 * The panel stack a viewport gets when its host composes nothing: the two
 * scrubbers, docked at the edges the dimensions they scrub read along. Exported
 * as Scene.DefaultPanels so a host that only wants to *add* a panel can render
 * it alongside its own instead of restating it.
 *
 * There is no floating panel column any more. The view settings that used to
 * fill it are a gear in the bottom-right HUD (`SceneModeControls`), and the
 * layer list and animations live in the page's right-rail sidebar
 * (`sceneSidebarTabs.tsx`) — both outside the viewport. `Scene.Column` remains
 * for a host that has a panel of its own to float.
 */
export const DefaultScenePanels = () => (
  <>
    <SceneDock side="right">
      <ZSliderPanel />
    </SceneDock>
    <SceneDock side="bottom">
      <DimSliderPanel />
    </SceneDock>
  </>
);

/**
 * The rendered scene: the WebGPU canvas plus its overlay chrome, filling its
 * host. Must sit under a `SceneProvider`; until that scope is ready it renders
 * the matching message inside its own frame, so a missing GPU or a loading
 * scene never blanks the page around it.
 *
 * `children` compose the overlay panel stack (see `DefaultScenePanels` for the
 * default shape and `Scene.Column` for what positions it).
 *
 * `inCanvas` is the other slot: host-provided R3F content mounted INSIDE the
 * canvas, in world space, after the scene's own interaction layers — a host
 * workflow's handles and markers (the registration workspace's gizmo). R3F
 * bridges React context into the canvas, so a host's own provider above the
 * viewport reaches these children exactly as the scene's stores do. The scene
 * neither knows nor cares what is in it; what it draws must follow the same
 * rules as the scene's own overlays (P17 two-plane rule, P20 handler
 * attachment).
 */
export type SceneViewportProps = {
  children?: ReactNode;
  inCanvas?: ReactNode;
  /**
   * The card a shape unfolds into, with what runs on it (default on). Off where
   * the host decides what a shape does: a blok composing the scene runs its own
   * action on a draw, and the full action card would pop up inside its UI.
   */
  annotationCards?: boolean;
  /**
   * Offer the quad layout (default off): the view switch gains "Quad", and the
   * viewport becomes four linked panels while it is chosen (`shell/quad`). For
   * a host that gives the scene its whole content area — the scene page.
   */
  layouts?: boolean;
};

export const SceneViewport = (props: SceneViewportProps) => {
  const status = useSceneScopeStatus();
  if (!props.layouts || status.phase !== "ready") return <SceneViewportBody {...props} />;
  return (
    <SceneGuard>
      <SceneViewportLayouts {...props} />
    </SceneGuard>
  );
};

/**
 * The page's viewport with the quad on offer. Only for a volume
 * (`sceneHasVolume`): a single plane's XZ and YZ cuts are lines, so a scene of
 * planes neither offers the quad nor opens in it, even when pinned to QUAD.
 * The frame stays mounted either way, so a layer that turns the scene into a
 * volume (or stops it being one) never remounts the canvas.
 */
const SceneViewportLayouts = (props: SceneViewportProps) => {
  const status = useSceneScopeStatus();
  const sceneId = status.scene?.id ?? null;
  const chosen = useSceneLayout(sceneId, status.scene?.preferredView);
  const setSceneLayout = useSetSceneLayout();
  const volumetric = useSceneStore((state) => sceneHasVolume(state.layers));
  const layout = volumetric ? chosen : "single";
  const layoutControl = useMemo<SceneLayoutControl | null>(
    () =>
      volumetric && sceneId
        ? { layout, setLayout: (next) => setSceneLayout(sceneId, next) }
        : null,
    [volumetric, sceneId, layout, setSceneLayout],
  );

  const quad = layout === "quad";
  return (
    <SceneLayoutContext.Provider value={layoutControl}>
      <QuadSceneFrame
        enabled={quad}
        onLeave={() => layoutControl?.setLayout("single")}
        panelViewport={renderSlicePanel}
      >
        {/* The page's own viewport, in the same place either way: in the
            quad it is the 3D panel, with the planes the slices cut drawn
            in it. */}
        <SceneViewportBody
          {...props}
          inCanvas={
            <>
              {quad && <QuadPrimaryGuides />}
              {quad && <QuadPrimaryMaskDraft />}
              {props.inCanvas}
            </>
          }
        />
      </QuadSceneFrame>
    </SceneLayoutContext.Provider>
  );
};

/**
 * The viewport's bottom bar: the mode switch with the annotate palette, and
 * the design tool bars above it. In the quad it is drawn over the whole frame
 * (`SceneHudSlotContext`) — these act on all four panels — and in the
 * viewport otherwise. A portal, so the stores are the viewport's either way.
 */
const SceneBottomBar = ({ children }: { children: ReactNode }) => {
  const slot = useSceneHudSlot();
  return slot ? createPortal(children, slot) : <>{children}</>;
};

/** A quad slice panel's viewport: the scene, its probe and its own Z slider, no chrome. */
const renderSlicePanel: QuadPanelViewport = ({ inCanvas, children }) => (
  <SceneViewportBody variant="panel" inCanvas={inCanvas}>
    {children}
  </SceneViewportBody>
);

const SceneViewportBody = (
  props: SceneViewportProps & {
    /**
     * `panel`: one slice panel of the quad. It draws, navigates and probes,
     * and nothing else: no HUD, no toolbars, no menus, no window-level key
     * handlers (the 3D panel has them, and its mode reaches the slices
     * through the quad's mirror), no snapshot and nothing written back to the
     * scene. Four panels each answering every key would act four times.
     */
    variant?: "full" | "panel";
  },
) => {
  const status = useSceneScopeStatus();
  // Light theme: see-through, unless the scene picked a background of its own.
  const seeThrough = useTheme().resolvedTheme === "light" && !status.scene?.backgroundColor;
  const full = props.variant !== "panel";
  const viewportRef = useViewportRef();

  if (status.phase !== "ready") {
    // A missing GPU is an environment problem, not a scene problem — saying
    // "scene initialization failed" would send the reader hunting in the
    // wrong place.
    const message =
      status.phase === "no-scene"
        ? "No scene selected."
        : status.phase === "error"
          ? `${
              status.error instanceof WebGPUUnavailableError
                ? "This scene cannot be rendered"
                : "Scene initialization failed"
            }: ${status.error.message}`
          : "Initializing scene data...";
    return (
      <div className={cn("relative h-full w-full overflow-hidden rounded-lg text-foreground", !seeThrough && "dark bg-black")}>
        <div className="flex h-full w-full items-center justify-center px-8 text-center text-sm text-foreground/80">
          {message}
        </div>
      </div>
    );
  }

  return (
    <SceneGuard>
      {/* What a menu in the viewport runs and gets a lens back from lands in
          the scene as a layer. */}
      <SceneResultSink>
      {/* Dark theme: the canvas is a black surface, and `dark` resolves the
          chrome drawn over it (buttons, popovers in place, borders) to its
          dark tokens. Light theme: the canvas is see-through, the page shows
          around the data and each fluorescence layer sits on its own black
          (ImageBacking), the chrome on the page's own tokens. A scene with a
          background colour of its own keeps it in either. `text-foreground`
          too: `color` inherits as a computed value, so without it the page's
          text colour would carry into the canvas. */}
      <div
        ref={viewportRef}
        {...{ [VIEWPORT_ATTRIBUTE]: "" }}
        className={cn("relative h-full w-full overflow-hidden rounded-lg text-foreground", !seeThrough && "dark bg-black")}
        style={backgroundStyle(status.scene.backgroundColor)}
      >
        {full && <KeyboardModeController />}
        {full && <KeyboardLayerVisibility />}
        <ModeCompatGuard />
        {/* Gives the scene its card tile on first open. Renders null. */}
        {full && <SceneAutoSnapshot />}
        {/* OUTSIDE <SceneWrapper> deliberately: the canvas awaits
            renderer.init() before mounting any child, and brick fetch/decode/
            repack need no device — starting here overlaps the network with
            GPU setup. SceneCanvasRuntime (inside) binds the renderer. */}
        <SceneDataRuntime />
        <SceneWrapper>
          <LongCommitProfiler id="scene-canvas">
          <ToneMappingSync />
          <ambientLight intensity={0.7} />
          <pointLight position={[100, 100, 100]} />

          <PointerMoveGate />
          <PerfFrameProbe />
          <CameraController />
          {/* After CameraController: opens and ends every press on the canvas
              (`platform/input/pressLedger.ts`) and gives the installed
              controls their button map per press (camera or tool). */}
          <PressLedgerDriver />
          {/* Also after CameraController: needs the installed controls to pan
              and dolly against. Arrow keys, so it lives in the canvas rather
              than with the other keyboard components outside it. */}
          {full && <KeyboardSceneNavigation />}
          {/* Trackpad swipe/pinch; also needs the installed controls. */}
          <ScrollGestureNavigation />
          {/* Must follow CameraController: fits the as-loaded scene extent
              before the first painted frame (and on 2D/3D remounts). */}
          <InitialCameraFit />
          {/* Also after CameraController: drives the camera along a playing
              tour. Idle (and free) until something calls `play`. */}
          {full && <AnimationPlayer />}
          <QualityAdapter />
          <CanvasSync />
          <TabVisibilitySync />
          {/* Annotation outlines are hairline-thin to pick without this. */}
          <LinePickTuning />
          {/* Double-click or right-click anywhere: what is at that pixel. */}
          {full && <SceneProbeMenu />}
          {full && <SceneScreenshot />}
          {/* Feeds SceneBrandTheme the majority hue of the rendered pixels. */}
          {full && <CanvasHueProbe />}

          {/* Interaction Layers */}
          {/* The SceneAxis is a simple XYZ axis helper that also shows the scale of the scene */}
          <SceneAxis />
          <ScaleGrid />

          {seeThrough && <ImageBacking />}
          <SceneModeContent />
          {/* The crop box: its `s` gesture and its outline, in 2D and 3D. */}
          {full && <CropBoxGesture />}
          {/* A committed crop comes to the middle of the view (and is the
              orbit pivot in 3D). */}
          {full && <CropOrbitPivot />}

          {props.inCanvas}

          {/* The camera published to the stores, and the brick system bound to
              this renderer: what every host that draws a scene renders. */}
          <SceneCanvasRuntime />
          <WhenDebug>
            <BrickResidencyOverlay />
          </WhenDebug>

          </LongCommitProfiler>
        </SceneWrapper>

        {/* The panel stack is the host's to compose — see DefaultScenePanels
            for the shape, and Scene.Column for what positions it. Panels
            below this line are the renderer's own (they answer to the
            canvas, not to a layout choice) and are not composable. */}
        <LongCommitProfiler id="scene-chrome">
          {props.children ?? <DefaultScenePanels />}
        </LongCommitProfiler>

        {full && (
          <WhenDebug>
            <DebugPanel sections={DEBUG_SECTIONS} />
          </WhenDebug>
        )}
        {/* The renderer's own overlays, bracketed so their commits are
            attributable: the probe HUD in particular used to sit outside
            every profiler, which made a re-render storm show up as
            unexplained main-thread time. */}
        <LongCommitProfiler id="scene-overlays">
          {/* The annotation and mesh lists live in their sidebar tabs; the
              viewport keeps the Backspace-delete keybinding — sidebar tabs
              unmount when inactive, and a keybinding may not go with them. */}
          {full && <RoiDeleteKeybinding />}
          {/* The button on the hovered annotation and the card it unfolds
              into — what is known about the shape and what runs on it with
              the image. The one overlay that follows a shape rather than a
              corner. */}
          {/* The floats draw a staged layer with its ordinary card; the
              cards are the shell's, so they are handed in here. */}
          {full && (
          <LayerCardSlotContext.Provider value={SingleLayerCard}>
            {props.annotationCards !== false && <AnnotationHoverCard />}
            {props.annotationCards !== false && <MeshFloat />}
            {/* A double-click or right-click (`SceneProbeMenu`): the values,
                the shapes, the mesh and what runs on the layer at that pixel.
                Always: `SceneProbeMenu` is. */}
            <ProbeFloat />
          </LayerCardSlotContext.Provider>
          )}
          <AttributeProbeTracker />
          <ProbePointPinner />
          <StaleProbeReconciler />
          <ProbeReadoutSettler />
          <ScaleBar />
          {/* What each colour of the picture shows: target, antibody, dye. */}
          {full && <ChannelLegend />}
          {/* While Q is held: what the depth hues mean, in its place. */}
          {full && <DepthCodeLegend />}
          {/* Bottom-left, under the scale bar: both answer "what am I
              actually looking at" — one in world units, one in pixels. */}
          {full && <CenterLodReadout />}
          {full && <DrawSizeReadout />}
          {/* The probe readout and the acquisition metadata are not here:
              they are the page sidebar's "Inspect" tab
              (`features/probe/ProbePanel.tsx`,
              `features/annotations/ProbeMetadata.tsx`). */}
          {/* The bottom HUD row: the annotate palette (ANNOTATE only) and the
              mask tools (DESIGN on a mask only) sit beside the mode switch
              that armed them, on the same baseline. */}
          {full && (
            <SceneBottomBar>
              <div className="pointer-events-none absolute bottom-2 right-2 z-30 flex items-end gap-2">
                <AnnotationToolbar />
                <MaskDesignToolbar />
                <SceneModeControls />
              </div>
              <MeshDesignToolbar />
            </SceneBottomBar>
          )}

          {full && <CropChip />}
          {/* Why a click on data still streaming in did nothing. */}
          <LoadingClickChip />
          {/* Not in the bar: the bar moves when the quad comes or goes, and
              the session's reader must stay mounted through that. */}
          {full && <MaskDesignHost />}
          {/* Last, and the only overlay that covers the canvas: on top of
              everything it documents. */}
          {full && <SceneShortcuts />}
        </LongCommitProfiler>
      </div>
      </SceneResultSink>
    </SceneGuard>
  );
};
