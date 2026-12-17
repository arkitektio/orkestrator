import * as THREE from "three";

/** What a drop needs of the stage's canvas: its camera, its scene, and the element it draws in. */
export type StageHandle = { camera: THREE.Camera; scene: THREE.Scene; canvas: HTMLCanvasElement };

/**
 * How an agent's meshes say what they take, in their `userData`: `agent`, whose they are,
 * and `carries`: "dynamic" (put down anywhere on its top) or "fixed" (in one of its slots).
 * A mesh without `carries` is not landed on: a drop goes through it to what is behind.
 */
export type CarrierMark = { agent?: string; carries?: "dynamic" | "fixed" };

/** Where a drop lands: the point in the room, and the agent it lands on (null: the floor). */
export type Landing = { point: THREE.Vector3; carrier: string | null };

const raycaster = new THREE.Raycaster();
const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const up = new THREE.Vector3();
const DOWN = new THREE.Vector3(0, -1, 0);
/** How far above its base a settling thing looks down from, so it finds the top it stands on. */
const SETTLE_LIFT = 0.002;

/** Point the ray through `point` (viewport pixels). */
const aim = (stage: StageHandle, point: { clientX: number; clientY: number }) => {
  const rect = stage.canvas.getBoundingClientRect();
  const ndc = new THREE.Vector2(((point.clientX - rect.left) / rect.width) * 2 - 1, -((point.clientY - rect.top) / rect.height) * 2 + 1);
  raycaster.setFromCamera(ndc, stage.camera);
};

/** The agent under `point` (viewport pixels), whether or not things can be put on it; null for the floor. */
export const thingAt = (stage: StageHandle, point: { clientX: number; clientY: number }): string | null => {
  aim(stage, point);
  const marked: THREE.Object3D[] = [];
  stage.scene.traverseVisible((object) => {
    if ((object.userData as CarrierMark).agent) marked.push(object);
  });
  const hit = raycaster.intersectObjects(marked, false)[0];
  return hit ? ((hit.object.userData as CarrierMark).agent ?? null) : null;
};

/**
 * The meshes a drop can land on, but none of `exclude`'s: a walk of the whole scene, so a drag
 * collects them once when it starts rather than on every move.
 */
export const carriersIn = (scene: THREE.Scene, exclude: ReadonlySet<string>): THREE.Object3D[] => {
  const carriers: THREE.Object3D[] = [];
  scene.traverse((object) => {
    const mark = object.userData as CarrierMark;
    if (mark.carries && mark.agent && !exclude.has(mark.agent)) carriers.push(object);
  });
  return carriers;
};

/** The first carrier along the ray: a dynamic one where its face looks up, a fixed one anywhere; else the floor. */
const firstLanding = (carriers: readonly THREE.Object3D[]): Landing | null => {
  const hit = raycaster.intersectObjects(carriers as THREE.Object3D[], false).find((candidate) => {
    const mark = candidate.object.userData as CarrierMark;
    if (mark.carries === "fixed") return true;
    return !!candidate.face && up.copy(candidate.face.normal).transformDirection(candidate.object.matrixWorld).y > 0.5;
  });
  if (hit) return { point: hit.point.clone(), carrier: (hit.object.userData as CarrierMark).agent ?? null };
  const onFloor = raycaster.ray.intersectPlane(floor, new THREE.Vector3());
  return onFloor ? { point: onFloor, carrier: null } : null;
};

/**
 * Where a drop at `point` (viewport pixels) lands in the room: on the top of a thing under it
 * (or in a thing with slots), else on the floor. `exclude` are the agents being dropped and
 * everything on them, which are not their own surface; `carriers`, when a drag collected them
 * already (`carriersIn`), saves walking the scene again.
 */
export const landing = (
  stage: StageHandle,
  point: { clientX: number; clientY: number },
  exclude: ReadonlySet<string>,
  carriers: readonly THREE.Object3D[] = carriersIn(stage.scene, exclude),
): Landing => {
  aim(stage, point);
  return firstLanding(carriers) ?? { point: new THREE.Vector3(), carrier: null };
};

/** Where a thing whose base is at `base` comes to rest when let go: straight down, onto what is beneath it, else the floor. */
export const settle = (scene: THREE.Scene, base: THREE.Vector3, exclude: ReadonlySet<string>): Landing => {
  raycaster.set(base.clone().add(new THREE.Vector3(0, SETTLE_LIFT, 0)), DOWN);
  raycaster.far = Infinity;
  const found = firstLanding(carriersIn(scene, exclude));
  // Below the floor already (or a ray that misses it): it stands on the floor where it is.
  return found ?? { point: new THREE.Vector3(base.x, 0, base.z), carrier: null };
};
