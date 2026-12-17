import { panCameraTo } from "@/core/data/scene/camera/cameraFit";
import { computeSphereFitPose } from "@/core/data/scene/camera/fitPose";
import { asNavControls, orbitCamera, panCamera, zoomCamera } from "@/core/data/scene/camera/keyboardNavigation";
import { NAVIGATE_BUTTONS_3D } from "@/core/data/scene/camera/navigateButtons";
import { navigationActionForKey, worldUnitsPerPixelAt } from "@/core/data/scene/camera/sceneNavigation";
import { attachScrollNavigation } from "@/core/data/scene/camera/scrollNavigation";
import { VIEW_DIRECTIONS } from "@/core/data/scene/camera/viewPresets";
import { isSceneNavigationTarget, isTypingTarget } from "@/core/dnd/keyboardTarget";
import { inOverlay } from "@/core/data/scene/input/inOverlay";
import { useSettings } from "@/core/settings/store/SettingsContext";
import { useLatestRef } from "@/core/util/hooks/useLatestRef";
import { OrbitControls } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";
import { agentBox } from "./stageMath";
import { useStageStore, useStageStoreApi } from "./stageStore";

/** The least that is framed, in meters: a lone tube does not fill the view. */
const MIN_RADIUS = 0.5;
const PADDING = 1.15;
const NEAR = 0.01;
const FAR = 200;

type Controls = NonNullable<ReturnType<typeof asNavControls>> & THREE.EventDispatcher<{ start: object; change: object }>;

const useNavControls = (): Controls | null => asNavControls(useThree((state) => state.controls)) as Controls | null;

/**
 * Opens on the whole room (`box`) and answers the store's camera requests. The opening fit
 * follows a resize until the camera is first moved, by hand or by a request; never after.
 */
const Framing = ({ box, world, extents }: { box: THREE.Box3; world: ReadonlyMap<string, THREE.Matrix4>; extents: ReadonlyMap<string, unknown> }) => {
  const camera = useThree((state) => state.camera) as THREE.PerspectiveCamera;
  const size = useThree((state) => state.size);
  const invalidate = useThree((state) => state.invalidate);
  const controls = useNavControls();
  const request = useStageStore((state) => state.camera);
  const store = useStageStoreApi();
  const touched = React.useRef(false);

  React.useEffect(() => {
    if (!controls) return;
    const touch = () => {
      touched.current = true;
    };
    controls.addEventListener("start", touch);
    return () => controls.removeEventListener("start", touch);
  }, [controls]);

  const frame = React.useCallback(
    (direction: THREE.Vector3) => {
      if (!controls || size.width <= 0 || size.height <= 0) return;
      const sphere = box.getBoundingSphere(new THREE.Sphere());
      const pose = computeSphereFitPose(sphere.center, Math.max(sphere.radius, MIN_RADIUS), {
        fov: camera.fov,
        aspect: size.width / size.height,
        viewDirection: direction,
        padding: PADDING,
      });
      camera.position.copy(pose.position);
      camera.near = NEAR;
      camera.far = Math.max(FAR, pose.position.distanceTo(pose.target) * 4);
      camera.updateProjectionMatrix();
      controls.target.copy(pose.target);
      controls.update();
      invalidate();
    },
    [box, camera, controls, invalidate, size.height, size.width],
  );
  const frameRef = useLatestRef(frame);

  // Before the paint. Not on `box`: something put down does not move the view.
  React.useLayoutEffect(() => {
    if (!touched.current) frameRef.current(new THREE.Vector3(...VIEW_DIRECTIONS.iso));
  }, [controls, camera, size.width, size.height, frameRef]);

  React.useEffect(() => {
    if (!request || !controls) return;
    if (request.kind === "frame") {
      frame(request.view ? new THREE.Vector3(...VIEW_DIRECTIONS[request.view]) : camera.position.clone().sub(controls.target));
    } else {
      const pose = world.get(request.agent);
      // Just added: the room is being read again, and this runs once it stands there.
      if (!pose) return;
      panCameraTo(agentBox(extents.get(request.agent), pose).getCenter(new THREE.Vector3()), { camera, controls, size, invalidate });
    }
    touched.current = true;
    store.getState().cameraDone();
  }, [request, controls, frame, world, extents, camera, size, invalidate, store]);

  return null;
};

/** Trackpad and keys, as in mikro's scene: arrows pan, Shift+arrows zoom and turn, F frames everything. */
const Navigation = ({ active }: { active: boolean }) => {
  const camera = useThree((state) => state.camera);
  const gl = useThree((state) => state.gl);
  const height = useThree((state) => state.size.height);
  const invalidate = useThree((state) => state.invalidate);
  const controls = useNavControls();
  const store = useStageStoreApi();
  const setting = useSettings().settings.sceneScrollGesture;

  React.useEffect(
    () => attachScrollNavigation({ element: gl.domElement, camera, controls, setting, orbits: () => true, onMove: invalidate }),
    [gl, camera, controls, setting, invalidate],
  );

  React.useEffect(() => {
    if (!active || !controls) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (isTypingTarget(target) || inOverlay(target)) return;
      const action = navigationActionForKey(event.code, event.shiftKey, "3D");
      if (!action || action.kind === "z") return;
      if (action.kind === "frame") {
        event.preventDefault();
        store.getState().frame();
        return;
      }
      // With something selected the arrows are its own (`useStageKeys`).
      if (store.getState().selected || !isSceneNavigationTarget(target)) return;
      event.preventDefault();
      if (action.kind === "pan") panCamera(camera, controls, height, action.dx, action.dy);
      else if (action.kind === "zoom") zoomCamera(camera, controls, action.direction);
      else orbitCamera(controls, action.direction);
      // The keys move the view as a drag does: the opening fit is over.
      controls.dispatchEvent({ type: "start" });
      invalidate();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [active, camera, controls, height, invalidate, store]);

  return null;
};

/** Publishes meters per pixel at the orbit target, for the scale bar. */
const ScaleSync = () => {
  const camera = useThree((state) => state.camera) as THREE.PerspectiveCamera;
  const height = useThree((state) => state.size.height);
  const controls = useNavControls();
  const store = useStageStoreApi();
  React.useEffect(() => {
    if (!controls) return;
    const sync = () => store.getState().setWorldUnitsPerPixel(worldUnitsPerPixelAt(camera, camera.position.distanceTo(controls.target), height));
    sync();
    controls.addEventListener("change", sync);
    return () => controls.removeEventListener("change", sync);
  }, [camera, controls, height, store]);
  return null;
};

/** The room's camera: its controls, where it opens, how it is moved. */
export const StageCamera = ({ active, ...framing }: { active: boolean } & React.ComponentProps<typeof Framing>) => (
  <>
    <OrbitControls makeDefault enableDamping mouseButtons={NAVIGATE_BUTTONS_3D} />
    <Framing {...framing} />
    <Navigation active={active} />
    <ScaleSync />
  </>
);
