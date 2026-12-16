import * as React from "react";
import * as THREE from "three";
import { useSpaceTaughtRoutesQuery } from "../../api/graphql";

const FRESH = "#22c55e";
const STALE = "#9ca3af";

/** Where a taught pose (a row-major 4x4, the mover's frame) is in the room. */
const placed = (pose: unknown, mover: THREE.Matrix4): THREE.Vector3 | null => {
  if (!Array.isArray(pose) || pose.length !== 16) return null;
  const [x, y, z] = [pose[3], pose[7], pose[11]].map(Number);
  if (![x, y, z].every(Number.isFinite)) return null;
  return new THREE.Vector3(x, y, z).applyMatrix4(mover);
};

/** One route's path: a line through its poses, dots where it stops. Never hit by a raycast,
 *  so arming and drops go through it. */
const TaughtPath = ({ points, stale }: { points: THREE.Vector3[]; stale: boolean }) => {
  const line = React.useMemo(() => {
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const material = new THREE.LineBasicMaterial({ color: stale ? STALE : FRESH, transparent: true, opacity: stale ? 0.5 : 0.9 });
    const made = new THREE.Line(geometry, material);
    made.raycast = () => null;
    return made;
  }, [points, stale]);
  React.useEffect(
    () => () => {
      line.geometry.dispose();
      (line.material as THREE.Material).dispose();
    },
    [line],
  );
  return (
    <group>
      <primitive object={line} />
      {points.map((point, index) => (
        <mesh key={index} position={point} raycast={() => null}>
          <sphereGeometry args={[0.012, 8, 8]} />
          <meshBasicMaterial color={stale ? STALE : FRESH} />
        </mesh>
      ))}
    </group>
  );
};

/** The routes taught to the movers in this room, drawn where their poses are: each mover's
 *  points composed with where it stands. Grey once stale. */
export const TaughtRoutes = ({ space, world }: { space: string; world: Map<string, THREE.Matrix4> }) => {
  const { data } = useSpaceTaughtRoutesQuery({ variables: { id: space }, fetchPolicy: "cache-and-network" });
  const paths = React.useMemo(
    () =>
      (data?.space.taughtRoutes ?? []).flatMap((route) => {
        const mover = world.get(route.mover.id);
        if (!mover || !Array.isArray(route.points)) return [];
        const points = route.points.map((pose: unknown) => placed(pose, mover)).filter((p): p is THREE.Vector3 => p !== null);
        return points.length > 0 ? [{ id: route.id, points, stale: route.stale }] : [];
      }),
    [data, world],
  );
  return (
    <>
      {paths.map((path) => (
        <TaughtPath key={path.id} points={path.points} stale={path.stale} />
      ))}
    </>
  );
};
