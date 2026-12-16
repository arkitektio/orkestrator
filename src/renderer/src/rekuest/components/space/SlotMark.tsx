import { useThemeColour } from "@arkitektio/bsx/renderer/bloks/scene/colour";
import { Html } from "@react-three/drei";
import * as React from "react";
import * as THREE from "three";
import { boxOf } from "./stageMath";

/** The size a slot without an extent (a point) is marked with. */
const POINT_SLOT = 0.03;

/**
 * A slot's outline on its agent: where a thing goes. The one a drag aims at is drawn strong;
 * with a `label` (Show slots) it is named, and a taken one is drawn in the brand's second hue.
 */
export const SlotMark = ({
  slot,
  target,
  label,
  taken = false,
}: {
  slot: { affineMatrix: unknown; extent?: readonly number[] | null };
  target: boolean;
  label?: string;
  taken?: boolean;
}) => {
  const [width, height, depth] = slot.extent && slot.extent.length === 3 ? boxOf(slot.extent) : [POINT_SLOT, POINT_SLOT, POINT_SLOT];
  const edges = React.useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(width, height, depth)), [width, height, depth]);
  React.useEffect(() => () => edges.dispose(), [edges]);
  const pose = React.useMemo(() => new THREE.Matrix4().fromArray((slot.affineMatrix as number[][]).flat()).transpose(), [slot.affineMatrix]);
  const colour = useThemeColour(target ? "primary" : taken && label ? "chart-2" : "muted-foreground");
  return (
    <group matrixAutoUpdate={false} matrix={pose}>
      <lineSegments geometry={edges} position={[0, height / 2, 0]} raycast={() => null}>
        <lineBasicMaterial color={colour} transparent opacity={target ? 1 : label ? 0.8 : 0.45} />
      </lineSegments>
      {label && (
        <Html position={[0, height, 0]} center zIndexRange={[9, 0]} style={{ pointerEvents: "none" }}>
          <span className="whitespace-nowrap rounded bg-background/75 px-1 text-[0.6rem] text-muted-foreground shadow-sm">
            {label}
            {taken ? " · taken" : ""}
          </span>
        </Html>
      )}
    </group>
  );
};
