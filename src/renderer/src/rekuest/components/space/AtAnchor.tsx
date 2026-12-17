import { useFrame } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";
import { type DrawnAgents, anchorPose } from "./anchors";
import { slotPose } from "./stageMath";

/**
 * What belongs to a slot that moves with its agent (its mark, the thing in it), drawn where the
 * slot's anchor is now. Its children are posed as if the slot were at its own pose, which is
 * where they stay while the anchor is not drawn.
 */
export const AtAnchor = ({
  agent,
  anchor,
  pose,
  drawn,
  children,
}: {
  agent: string;
  anchor: string;
  /** The slot's own pose; null when it has none. */
  pose: unknown;
  drawn: DrawnAgents;
  children: React.ReactNode;
}) => {
  const group = React.useRef<THREE.Group>(null);
  const key = JSON.stringify(pose ?? null);
  const back = React.useMemo(() => slotPose(JSON.parse(key)).invert(), [key]);
  useFrame(() => {
    if (!group.current) return;
    const now = anchorPose(drawn.get(agent), anchor);
    if (now) group.current.matrix.copy(now).multiply(back);
    else group.current.matrix.identity();
    group.current.matrixWorldNeedsUpdate = true;
  });
  return (
    <group ref={group} matrixAutoUpdate={false}>
      {children}
    </group>
  );
};
