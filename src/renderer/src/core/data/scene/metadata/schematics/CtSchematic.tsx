import { useMemo } from "react";
import type { DeviceLike } from "../MetadataChrome";
import { IsoSchematic } from "./IsoSchematic";
import { buildCtScene, inspectCt, type CtStateLike } from "./ctScene";
import { deviceSections } from "./SchematicInspector";

/** A recorded CT scanner state, drawn (see `ctScene.ts`), with an inspect button. */
export const CtSchematic = ({
  state,
  className,
}: {
  state: CtStateLike & { devices?: readonly DeviceLike[] | null };
  className?: string;
}) => {
  const scene = useMemo(() => buildCtScene(state), [state]);
  const inspection = useMemo(
    () => ({ title: "CT scanner", sections: [...inspectCt(state), ...deviceSections(state.devices)], raw: state }),
    [state],
  );
  return <IsoSchematic scene={scene} className={className} minAspect={1.4} inspection={inspection} />;
};
