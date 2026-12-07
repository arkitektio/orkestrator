import { useMemo } from "react";
import { IsoSchematic } from "./IsoSchematic";
import { buildRigScene, type RigStateLike } from "./rigScene";

/** A recorded patch-clamp rig state, drawn (see `rigScene.ts`). */
export const RigSchematic = ({ state, className }: { state: RigStateLike; className?: string }) => {
  const scene = useMemo(() => buildRigScene(state), [state]);
  return <IsoSchematic scene={scene} className={className} minAspect={1.5} />;
};
