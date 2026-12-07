import type { ReactNode } from "react";
import { MikroGuard } from "@/mikro/api/funcs";
import { SceneHostGuard } from "../../scene/sceneHost";
import { BlinkKey } from "../canvas/BlinkKey";
import { Gizmo } from "../canvas/Gizmo";
import { LandmarkMarkers } from "../canvas/LandmarkMarkers";
import { LandmarkPicker } from "../canvas/LandmarkPicker";
import { MovingOutline } from "../canvas/MovingOutline";
import { NudgeKeys } from "../canvas/NudgeKeys";
import { PreviewSync } from "../canvas/PreviewSync";
import { RegistrationStoreProvider } from "../store/context";
import { StagingPairProvider, type StagingPair } from "./context";
import { StagingPanel } from "./StagingPanel";
import { StagingSession } from "./StagingSession";

/**
 * Align two COORDINATE SYSTEMS before anything connects them.
 *
 * The sibling of `Registration` (which adjusts an edge that exists, on a saved
 * scene): the same session store, gizmo, numbers and landmark fit, over a
 * picture that is saved nowhere (`stagingScene.ts`) and with a Create in place
 * of a Save (`useStagingSave.ts`). Hosted on its own page
 * (`pages/CoordinateRegistrationPage`):
 *
 *   <Scene.Provider scene={stageScenes(…)}>
 *     <RegistrationStaging.Provider pair={pair}>
 *       <ModelPage additionalSidebars={<Sidebars.Tab label="Registration"><RegistrationStaging.Sidebar /></Sidebars.Tab>}>
 *         <Scene.Viewport inCanvas={<RegistrationStaging.CanvasLayer />} />
 *       </ModelPage>
 *     </RegistrationStaging.Provider>
 *   </Scene.Provider>
 */
const CanvasLayer = () => (
  <>
    <StagingSession />
    <PreviewSync />
    <NudgeKeys />
    <BlinkKey />
    <LandmarkPicker />
    <MovingOutline />
    <LandmarkMarkers />
    <Gizmo />
  </>
);

/** Guarded from the OUTSIDE (CLAUDE.md §1): the panel's mutations need mikro. */
const Sidebar = () => (
  <SceneHostGuard fallback={<div className="p-4 text-center text-xs text-muted-foreground">Loading…</div>}>
    <MikroGuard fallback={<></>}>
      <StagingPanel />
    </MikroGuard>
  </SceneHostGuard>
);

const Provider = (props: { pair: StagingPair; children: ReactNode }) => (
  <RegistrationStoreProvider>
    <StagingPairProvider pair={props.pair}>{props.children}</StagingPairProvider>
  </RegistrationStoreProvider>
);

export const RegistrationStaging = { Provider, CanvasLayer, Sidebar };
