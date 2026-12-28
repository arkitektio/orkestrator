// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createVolumeInputsTracker } from "../../platform/gpu/volumeCompositor";
import { LABEL_PASS_OBJECT, VOLUME_PASS_OBJECT } from "../../platform/visibility/passVisibility";

/**
 * Which targets a frame re-renders, on the real compositor with a renderer
 * that only writes down what it was asked to draw. The masks used to be
 * raymarched live in every canvas frame.
 */

const three = vi.hoisted(() => ({ state: null as unknown, frame: null as null | ((s: unknown) => void) }));
vi.mock("@react-three/fiber", () => ({
  useThree: (selector: (s: unknown) => unknown) => selector(three.state),
  useFrame: (callback: (s: unknown) => void) => {
    three.frame = callback;
  },
}));

const viewer = {
  residencyVersion: 0,
  poolsVersion: 0,
  volumeInputs: createVolumeInputsTracker(),
  registerVolumeCompositor: () => {},
};
vi.mock("../bricks/store/brickSlice", () => ({ useBrickStoreApi: () => ({ getState: () => viewer }) }));
vi.mock("../../platform/stores/viewStore", () => ({
  useViewStoreApi: () => ({ getState: () => ({ cameraMoving: false, interacting: false }) }),
}));
const mode = { cinematic: false, post: {}, depthView: null };
vi.mock("../../platform/stores/modeStore", () => ({
  useModeStore: (selector: (s: unknown) => unknown) => selector(mode),
  useModeStoreApi: () => ({ getState: () => mode }),
}));
vi.mock("../../platform/input/sceneInput", () => ({
  toolPressOpen: () => false,
  usePressLedger: () => ({ onEnd: () => () => {} }),
}));

const { VolumeCompositor } = await import("./VolumeCompositor");

const box = (tag: string | null, material: THREE.Material) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);
  if (tag) mesh.userData[tag] = true;
  return mesh;
};

const setup = ({ withImage = true, withOccluder = false } = {}) => {
  const scene = new THREE.Scene();
  const clear = () => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
  const image = box(VOLUME_PASS_OBJECT, clear());
  const mask = box(LABEL_PASS_OBJECT, clear());
  const marker = box(null, clear());
  const wall = box(null, new THREE.MeshBasicMaterial());
  if (withImage) scene.add(image);
  scene.add(mask, marker);
  if (withOccluder) scene.add(wall);
  const names = new Map<THREE.Object3D, string>([
    [image, "image"],
    [mask, "mask"],
    [marker, "marker"],
    [wall, "wall"],
  ]);

  let target: THREE.RenderTarget | null = null;
  const passes: { offscreen: boolean; drew: string[]; clears: boolean }[] = [];
  const gl = {
    autoClear: true,
    getPixelRatio: () => 1,
    getRenderTarget: () => target,
    setRenderTarget: (next: THREE.RenderTarget | null) => {
      target = next;
    },
    setClearColor: () => {},
    getClearColor: (color: THREE.Color) => color,
    getClearAlpha: () => 0,
    render: (what: THREE.Object3D) => {
      const drew: string[] = [];
      what.traverseVisible((object) => {
        if ((object as THREE.Mesh).isMesh) drew.push(names.get(object) ?? `quad${object.renderOrder}`);
      });
      passes.push({ offscreen: target !== null, drew: drew.sort(), clears: gl.autoClear });
    },
  };
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
  camera.position.z = 5;
  three.state = {
    gl,
    scene,
    camera,
    invalidate: () => {},
    size: { width: 100, height: 100 },
    viewport: { initialDpr: 1 },
  };
  render(<VolumeCompositor />);
  const frame = () => {
    passes.length = 0;
    act(() => three.frame!(three.state));
    return passes.map((pass) => ({ ...pass }));
  };
  const setMaskOpacity = (value: number) => {
    (mask.material as THREE.Material).userData.labelOpacity = { value };
  };
  /** What the image quad is laid over, and what is laid over it. */
  const maskOrder = () => {
    let order = 0;
    for (const child of scene.children) if (child !== mask && child.renderOrder !== 1 && child.renderOrder > 0) order = child.renderOrder;
    return order;
  };
  return { frame, mask, camera, scene, setMaskOpacity, maskOrder };
};

afterEach(cleanup);
const canvas = (...drew: string[]) => ({ offscreen: false, drew: drew.sort(), clears: true });
const off = (clears: boolean, ...drew: string[]) => ({ offscreen: true, drew: drew.sort(), clears });

describe("VolumeCompositor", () => {
  it("draws images and masks once, then only lays their targets over the canvas", () => {
    const { frame } = setup();
    expect(frame()).toEqual([off(true, "mask"), off(true, "image"), canvas("marker", "quad1", "quad2")]);
    // A hover, an annotation, a probe frame: nothing is marched.
    expect(frame()).toEqual([canvas("marker", "quad1", "quad2")]);
  });

  it("re-marches only the side that changed", () => {
    const { frame, camera } = setup();
    frame();
    viewer.volumeInputs.bumpLabel("label-lut");
    expect(frame()[0]).toEqual(off(true, "mask"));
    viewer.volumeInputs.bumpImage("channel-window");
    expect(frame()[0]).toEqual(off(true, "image"));
    camera.position.x = 1;
    expect(frame()).toHaveLength(3);
  });

  it("re-marches the images when an opaque mask they end at moved, not when it is recoloured", () => {
    const { frame, setMaskOpacity, maskOrder } = setup({ withOccluder: true });
    setMaskOpacity(1);
    // Masks first, over the occluders' depth; the images then read that depth,
    // so the occluders are not drawn a second time.
    expect(frame().filter((pass) => pass.offscreen)).toEqual([
      off(true, "wall"),
      off(false, "mask"),
      off(true, "image"),
    ]);
    // The images' light is in front of the mask: theirs is the upper quad.
    expect(maskOrder()).toBeLessThan(1);
    viewer.volumeInputs.bumpLabel("label-lut");
    expect(frame().filter((pass) => pass.offscreen)).toEqual([off(true, "wall"), off(false, "mask")]);
    viewer.volumeInputs.bumpLabelDepth("label-lut");
    expect(frame().filter((pass) => pass.offscreen)).toContainEqual(off(true, "image"));
    expect(frame().filter((pass) => pass.offscreen)).toEqual([]);
  });

  it("draws the whole image behind a mask that lets it through", () => {
    const { frame, setMaskOpacity, maskOrder } = setup();
    setMaskOpacity(1);
    frame();
    setMaskOpacity(0.5);
    viewer.volumeInputs.bumpLabel("label-uniforms");
    expect(frame().filter((pass) => pass.offscreen)).toEqual([off(true, "mask"), off(true, "image")]);
    expect(maskOrder()).toBe(2);
  });

  it("caches a mask with no image volume beside it", () => {
    const { frame } = setup({ withImage: false });
    expect(frame()).toEqual([off(true, "mask"), canvas("marker", "quad2")]);
    expect(frame()).toEqual([canvas("marker", "quad2")]);
  });

  it("lays the occluders' depth under the mask, and keeps it", () => {
    const { frame } = setup({ withImage: false, withOccluder: true });
    expect(frame()).toEqual([
      off(true, "wall"),
      off(false, "mask"),
      canvas("marker", "quad2", "wall"),
    ]);
  });

  it("drops the composite with the mask, and leaves every object as it was", () => {
    const { frame, mask, scene } = setup({ withImage: false });
    frame();
    expect(mask.visible).toBe(true);
    scene.remove(mask);
    expect(frame()).toEqual([canvas("marker")]);
  });
});
