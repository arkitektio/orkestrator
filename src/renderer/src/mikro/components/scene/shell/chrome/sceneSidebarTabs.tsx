import type { ReactNode } from "react";
import { SceneGuard, useSceneScopeStatus } from "../SceneProvider";
import { SceneResultSink } from "../../features/results/SceneResultSink";
import { useSceneStore } from "../../platform/stores/sceneStore";
import { AnimationPanel } from "../../features/animation/AnimationPanel";
import { ProbeMetadata } from "../../features/annotations/ProbeMetadata";
import { LayerControlPanel } from "../layerPanel/LayerControlPanel";
import { MeshesPanel } from "../../features/meshes/MeshesPanel";
import { ProbePanel } from "../../features/probe/ProbePanel";
import { LongCommitProfiler } from "../../platform/perf/commitProfiler";

/**
 * Scene panels as ModelPage sidebar tabs
 * (`additionalSidebars={<Sidebars.Tab label="Layers"><SceneLayersSidebar /></Sidebars.Tab>}`).
 * They require the page to be wrapped in a `SceneProvider` — the rail renders
 * OUTSIDE the content area, which is exactly why the provider is a separate
 * component from the viewport.
 */

/**
 * What a scene tab says while there is nothing to show: the sidebar exists for
 * the page's whole lifetime (it is a sibling of the content area), so it sees
 * every scope phase — a dataset with no scene, a scene still initializing, a
 * WebGPU failure.
 */
const SidebarFallback = () => {
  const status = useSceneScopeStatus();
  const message =
    status.phase === "no-scene"
      ? "No scene selected."
      : status.phase === "error"
        ? `Scene unavailable: ${status.error.message}`
        : "Loading scene…";
  return (
    <div className="p-4 text-center text-xs text-muted-foreground">{message}</div>
  );
};

const InspectFallback = ({ withoutScene }: { withoutScene?: ReactNode }) => {
  const { phase } = useSceneScopeStatus();
  return (
    <div className="flex h-full min-h-0 flex-col overflow-y-auto">
      <SidebarFallback />
      {(phase === "no-scene" || phase === "error") && withoutScene}
    </div>
  );
};

const SceneLayersSidebarBody = () => {
  // Safe: only rendered under SceneGuard, so the store scope exists.
  const sceneId = useSceneStore((s) => s.id);
  return <LayerControlPanel sceneId={sceneId} variant="sidebar" />;
};

/** The layer list as a sidebar tab. */
export const SceneLayersSidebar = () => (
  <SceneGuard fallback={<SidebarFallback />}>
    <SceneResultSink>
    <SceneLayersSidebarBody />
    </SceneResultSink>
  </SceneGuard>
);

/** The camera-tour editor/player as a sidebar tab. */
export const SceneAnimationsSidebar = () => (
  <SceneGuard fallback={<SidebarFallback />}>
    <SceneResultSink>
    <AnimationPanel variant="sidebar" />
    </SceneResultSink>
  </SceneGuard>
);

/**
 * The scene's annotation layers — their cards, each with its shapes and the
 * selection in it. No page mounts this as a tab any more (the Layers tab has
 * the same cards); it stays for the `MikroSceneAnnotations` blok part.
 */
export const SceneAnnotationsSidebar = () => (
  <SceneGuard fallback={<SidebarFallback />}>
    <SceneResultSink>
    <SceneAnnotationLayersBody />
    </SceneResultSink>
  </SceneGuard>
);

const ANNOTATION_KINDS = ["AnnotationLayer"] as const;

const SceneAnnotationLayersBody = () => {
  const sceneId = useSceneStore((s) => s.id);
  return <LayerControlPanel sceneId={sceneId} variant="sidebar" kinds={ANNOTATION_KINDS} />;
};

/**
 * Every mesh instance in the scene, as a sidebar tab: a mesh collection's page
 * (other pages list them in the mesh layer's card). Hosts mount it only when
 * the scene HAS a mesh layer (`sceneHasMeshLayer`) — the panel is empty and
 * meaningless otherwise, and a dead tab in the rail is worse than no tab.
 */
export const SceneMeshesSidebar = () => (
  <SceneGuard fallback={<SidebarFallback />}>
    <SceneResultSink>
    <MeshesPanel variant="sidebar" />
    </SceneResultSink>
  </SceneGuard>
);

/**
 * The probe readout, the pinned probe points and the acquisition metadata
 * anchored at them, as a sidebar tab — what the cursor reads in PROBE mode
 * (hold P), what a click there pins, and what was recorded about those
 * places, or about what every visible layer shows. Labelled "Inspect" by the
 * pages. Composed here because the two halves are different features.
 *
 * `withoutScene` is what the page can say without any layer to look at: a
 * dataset's whole acquisition, while it is in no scene or none can be drawn.
 */
export const SceneProbeSidebar = ({ withoutScene }: { withoutScene?: ReactNode }) => (
  <SceneGuard fallback={<InspectFallback withoutScene={withoutScene} />}>
    <SceneResultSink>
    <LongCommitProfiler id="probe-panel">
      <div className="flex h-full min-h-0 flex-col gap-6 overflow-y-auto p-4">
        <ProbePanel />
        <ProbeMetadata />
      </div>
    </LongCommitProfiler>
    </SceneResultSink>
  </SceneGuard>
);
