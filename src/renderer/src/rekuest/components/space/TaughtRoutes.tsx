import * as React from "react";
import * as THREE from "three";
import { type SpaceTaughtRoutesQuery, useSpaceTaughtRoutesQuery } from "../../api/graphql";

/** How often the room's routes are read again while the stage is on screen. */
const ROUTES_POLL_MS = 5000;

const FRESH = "#22c55e";
const STALE = "#9ca3af";

type Route = SpaceTaughtRoutesQuery["space"]["taughtRoutes"][number];

/** Where a taught pose (a row-major 4x4, the mover's frame) is in the room. */
const placed = (pose: unknown, mover: THREE.Matrix4): THREE.Vector3 | null => {
  if (!Array.isArray(pose) || pose.length !== 16) return null;
  const [x, y, z] = [pose[3], pose[7], pose[11]].map(Number);
  if (![x, y, z].every(Number.isFinite)) return null;
  return new THREE.Vector3(x, y, z).applyMatrix4(mover);
};

/** How many pieces an arc is drawn in. */
const ARC_STEPS = 24;

/**
 * Between two slots with nothing taught in between: an arc lifted by a quarter of the way, so
 * it reads as "from here to there", not as the path the mover takes.
 */
const arcBetween = (from: THREE.Vector3, to: THREE.Vector3): THREE.Vector3[] => {
  const middle = from.clone().lerp(to, 0.5);
  middle.y += Math.max(0.05, from.distanceTo(to) * 0.25);
  const curve = new THREE.QuadraticBezierCurve3(from, middle, to);
  return curve.getPoints(ARC_STEPS);
};

/** One route: a line from its slot through what was taught to its other slot. Never hit by a
 *  raycast, so arming and drops go through it. */
const TaughtPath = ({ line: points, taught, ends, stale }: { line: THREE.Vector3[]; taught: THREE.Vector3[]; ends: THREE.Vector3[]; stale: boolean }) => {
  const colour = stale ? STALE : FRESH;
  const line = React.useMemo(() => {
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const material = new THREE.LineBasicMaterial({ color: colour, transparent: true, opacity: stale ? 0.5 : 0.9 });
    const made = new THREE.Line(geometry, material);
    made.raycast = () => null;
    return made;
  }, [points, colour, stale]);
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
      {/* The teach points: where it was shown to pass. */}
      {taught.map((point, index) => (
        <mesh key={`t${index}`} position={point} raycast={() => null}>
          <sphereGeometry args={[0.012, 8, 8]} />
          <meshBasicMaterial color={colour} />
        </mesh>
      ))}
      {/* The slots it runs between: rings on the spot, so they read apart from the teach points. */}
      {ends.map((point, index) => (
        <mesh key={`e${index}`} position={point} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
          <ringGeometry args={[0.018, 0.026, 24]} />
          <meshBasicMaterial color={colour} side={THREE.DoubleSide} transparent opacity={stale ? 0.5 : 0.9} />
        </mesh>
      ))}
    </group>
  );
};

/**
 * The routes taught to the movers in this room, from slot to slot through the poses they were
 * taught (each mover's points composed with where it stands). Grey once stale. `shows` says which
 * are drawn (all, or the selected agent's); `slotAt` where a slot is in the room now.
 */
export const TaughtRoutes = ({
  space,
  world,
  slotAt,
  shows,
  live,
}: {
  space: string;
  /** The stage is on screen: read again now and then, so a route taught meanwhile appears. */
  live: boolean;
  world: ReadonlyMap<string, THREE.Matrix4>;
  slotAt: (slot: string) => THREE.Vector3 | null;
  shows: (route: Route) => boolean;
}) => {
  const { data, startPolling, stopPolling } = useSpaceTaughtRoutesQuery({ variables: { id: space }, fetchPolicy: "cache-and-network" });
  React.useEffect(() => {
    if (!live) return;
    startPolling(ROUTES_POLL_MS);
    return stopPolling;
  }, [live, startPolling, stopPolling]);
  const paths = React.useMemo(
    () =>
      (data?.space.taughtRoutes ?? []).filter(shows).flatMap((route) => {
        const mover = world.get(route.mover.id);
        const taught =
          mover && Array.isArray(route.points)
            ? route.points.map((pose: unknown) => placed(pose, mover)).filter((point): point is THREE.Vector3 => point !== null)
            : [];
        const from = slotAt(route.fromSlot.id);
        const to = slotAt(route.toSlot.id);
        const ends = [from, to].filter((point): point is THREE.Vector3 => point !== null);
        const line = taught.length === 0 && from && to ? arcBetween(from, to) : [...(from ? [from] : []), ...taught, ...(to ? [to] : [])];
        return line.length > 1 || taught.length > 0 ? [{ id: route.id, line, taught, ends, stale: route.stale }] : [];
      }),
    [data, world, slotAt, shows],
  );
  return (
    <>
      {paths.map((path) => (
        <TaughtPath key={path.id} line={path.line} taught={path.taught} ends={path.ends} stale={path.stale} />
      ))}
    </>
  );
};
