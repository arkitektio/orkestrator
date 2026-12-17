import { useThemeColour } from "@arkitektio/bsx/renderer/bloks/scene/colour";
import * as React from "react";
import * as THREE from "three";
import { type AgentBody, matrixOf, type Reach } from "./useBodies";

/** How finely a shell's circles are drawn. */
const CIRCLE_STEPS = 96;

/** Never hit by a raycast, so picking and drops go through it. */
const unhit = () => null;

/** A sphere's three great circles, as line pairs (WebGPU draws no line loops). */
const circles = (radius: number): THREE.BufferGeometry => {
  const points: THREE.Vector3[] = [];
  const at = (plane: number, step: number) => {
    const angle = (step / CIRCLE_STEPS) * Math.PI * 2;
    const [a, b] = [Math.cos(angle) * radius, Math.sin(angle) * radius];
    return plane === 0 ? new THREE.Vector3(a, 0, b) : plane === 1 ? new THREE.Vector3(a, b, 0) : new THREE.Vector3(0, a, b);
  };
  for (let plane = 0; plane < 3; plane += 1) {
    for (let step = 0; step < CIRCLE_STEPS; step += 1) points.push(at(plane, step), at(plane, step + 1));
  }
  return new THREE.BufferGeometry().setFromPoints(points);
};

/** One surface of a reach: a faint skin, tinting what is inside or behind it, and its lines. */
const Surface = ({ skin, lines, colour, strong, height = 0 }: { skin: THREE.BufferGeometry; lines: THREE.BufferGeometry; colour?: string; strong: boolean; height?: number }) => {
  React.useEffect(
    () => () => {
      skin.dispose();
      lines.dispose();
    },
    [skin, lines],
  );
  return (
    <group position={[0, height, 0]}>
      <mesh geometry={skin} raycast={unhit}>
        <meshBasicMaterial color={colour} transparent opacity={strong ? 0.08 : 0.04} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <lineSegments geometry={lines} raycast={unhit}>
        <lineBasicMaterial color={colour} transparent opacity={strong ? 0.7 : 0.35} depthWrite={false} />
      </lineSegments>
    </group>
  );
};

const Ball = ({ radius, ...look }: { radius: number; colour?: string; strong: boolean }) => {
  const skin = React.useMemo(() => new THREE.SphereGeometry(radius, 48, 32), [radius]);
  const lines = React.useMemo(() => circles(radius), [radius]);
  return <Surface skin={skin} lines={lines} {...look} />;
};

const Box = ({ width, height, depth, ...look }: { width: number; height: number; depth: number; colour?: string; strong: boolean }) => {
  const skin = React.useMemo(() => new THREE.BoxGeometry(width, height, depth), [width, height, depth]);
  const lines = React.useMemo(() => new THREE.EdgesGeometry(skin), [skin]);
  return <Surface skin={skin} lines={lines} height={height / 2} {...look} />;
};

/** A pose that only changes when its numbers do; null when it is none. */
const usePose = (pose: unknown): THREE.Matrix4 | null => {
  const key = JSON.stringify(pose ?? null);
  return React.useMemo(() => matrixOf(JSON.parse(key)), [key]);
};

/**
 * What an agent could reach in theory, from its body: a shell (its inner ball is too close)
 * or a box, as takt's `reach.rs` reads them. Outside is impossible, inside only maybe. `strong`
 * for the selected agent's.
 */
export const ReachMark = ({ reach, strong }: { reach: Reach; strong: boolean }) => {
  const colour = useThemeColour(strong ? "primary" : "muted-foreground");
  const pose = usePose(reach.affineMatrix);
  if (!pose) return null;
  const [width, height, depth] = reach.extent ?? [];
  return (
    <group matrixAutoUpdate={false} matrix={pose}>
      {reach.outer != null ? (
        <>
          <Ball radius={reach.outer} colour={colour} strong={strong} />
          {!!reach.inner && <Ball radius={reach.inner} colour={colour} strong={strong} />}
        </>
      ) : (
        width != null && height != null && depth != null && <Box width={width} height={height} depth={depth} colour={colour} strong={strong} />
      )}
    </group>
  );
};

/** Where a movable agent's body may go, from where it was placed. */
export const RangeMark = ({ range }: { range: NonNullable<AgentBody["range"]> }) => {
  const colour = useThemeColour("chart-2");
  const pose = usePose(range.affineMatrix);
  const [width, height, depth] = range.extent;
  if (!pose || width === undefined || height === undefined || depth === undefined) return null;
  return (
    <group matrixAutoUpdate={false} matrix={pose}>
      <Box width={width} height={height} depth={depth} colour={colour} strong />
    </group>
  );
};
