import * as React from "react";
import * as THREE from "three";

/** An agent as it is drawn now: the group of its frame, and the points its scene blok names (`<Anchor>`). */
export type Drawn = { frame: THREE.Group; points: ReadonlyMap<string, THREE.Object3D> };

/** What is drawn on the stage, by agent: read as things move, never a reason to render. */
export type DrawnAgents = Map<string, Drawn>;

/**
 * Where the point `anchor` is now, in the agent's frame: position and turn only, as a look is
 * scaled to fit its extent and what stands on it is not. Null while it is not drawn.
 */
export const anchorPose = (drawn: Drawn | undefined, anchor: string): THREE.Matrix4 | null => {
  const point = drawn?.points.get(anchor);
  if (!drawn || !point) return null;
  point.updateWorldMatrix(true, false);
  drawn.frame.updateWorldMatrix(true, false);
  const position = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  point.matrixWorld.decompose(position, turn, new THREE.Vector3());
  return drawn.frame.matrixWorld.clone().invert().multiply(new THREE.Matrix4().compose(position, turn, new THREE.Vector3(1, 1, 1)));
};

/** Keep `agent` among what is drawn while its `frame` is; answers what hears the anchors of its scene blok. */
export const useDrawn = (drawn: DrawnAgents, agent: string, frame: THREE.Group | null) => {
  const points = React.useRef(new Map<string, THREE.Object3D>());
  React.useEffect(() => {
    if (!frame) return;
    drawn.set(agent, { frame, points: points.current });
    return () => void drawn.delete(agent);
  }, [agent, drawn, frame]);
  return React.useCallback((name: string, point: THREE.Object3D | null) => {
    if (point) points.current.set(name, point);
    else points.current.delete(name);
  }, []);
};
