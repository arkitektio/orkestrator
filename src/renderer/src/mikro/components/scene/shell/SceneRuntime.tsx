import type * as THREE from "three";
import { BrickSystemHost } from "../features/bricks/residency/BrickSystemHost";
import { BrickSystemProvider } from "../features/bricks/residency/BrickSystemProvider";
import { CameraMatrixSync } from "../platform/camera/CameraMatrixSync";
import { WorldTimeHost } from "./WorldTimeHost";

/**
 * What every host that DRAWS a scene must render, in two parts, because they
 * stand in different places: the scene's own viewport (`SceneViewport`) and a
 * stage that mounts the scene in its canvas (`SceneMount`) both render both.
 * What is a host's own (its camera controls, probing, overlays; a stage's
 * frame) it adds around them. The trackers that plan bricks are not here: they
 * need only the stores and start with the scope (`sceneTrackers.ts`).
 *
 * Add a piece the drawing cannot do without HERE, never to one host: a piece
 * on one list only is one the other host draws nothing without.
 */

/**
 * The data side: brick fetch, decode and repack, and where each layer's frames
 * sit in world time. Needs no renderer, so the viewport renders it OUTSIDE its
 * canvas (the canvas awaits the renderer's init before mounting a child, and
 * starting here overlaps the network with GPU setup); a stage, whose canvas is
 * already up, renders it inside.
 */
export const SceneDataRuntime = () => (
  <>
    <BrickSystemHost />
    <WorldTimeHost />
  </>
);

/**
 * The canvas side, inside the canvas that draws the scene: the camera published
 * to the stores (in the scene's own units, through `frame` when the scene is
 * mounted under a host's group) and the brick system bound to the renderer,
 * draining uploads every frame.
 */
export const SceneCanvasRuntime = ({ frame = null }: { frame?: THREE.Object3D | null }) => (
  <>
    <CameraMatrixSync frame={frame} />
    <BrickSystemProvider />
  </>
);
