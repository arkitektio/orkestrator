import { useMemo } from "react";
import { IsoSchematic } from "./IsoSchematic";
import { buildEmScene, inspectEm, type EmStateLike } from "./emScene";

/** An electron microscope as it recorded something, drawn (see `emScene.ts`), with an inspect button. */
export const EmSchematic = ({ state, className }: { state: EmStateLike; className?: string }) => {
  const scene = useMemo(() => buildEmScene(state), [state]);
  const inspection = useMemo(
    () => ({ title: "Electron microscope", sections: inspectEm(state), raw: state }),
    [state],
  );
  // A column is tall: squarer than the other drawings, or it is lost in the middle.
  return <IsoSchematic scene={scene} className={className} minAspect={1.1} inspection={inspection} />;
};
