import { useMemo } from "react";
import { IsoSchematic } from "./IsoSchematic";
import { buildCtScene, type CtStateLike } from "./ctScene";

/** A recorded CT scanner state, drawn (see `ctScene.ts`). */
export const CtSchematic = ({ state, className }: { state: CtStateLike; className?: string }) => {
  const scene = useMemo(() => buildCtScene(state), [state]);
  return <IsoSchematic scene={scene} className={className} minAspect={1.4} />;
};
