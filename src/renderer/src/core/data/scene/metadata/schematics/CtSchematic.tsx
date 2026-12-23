import { useMemo } from "react";
import type { DeviceLike } from "../MetadataChrome";
import { IsoSchematic } from "./IsoSchematic";
import { buildCtScene, inspectCt, type CtStateLike } from "./ctScene";
import { deviceSections, type InspectSection } from "./SchematicInspector";

/** A recorded CT scanner state, drawn (see `ctScene.ts`), with an inspect button. */
export const CtSchematic = ({
  state,
  parts,
  className,
}: {
  state: CtStateLike & { devices?: readonly DeviceLike[] | null };
  /** Each part it was recorded with and how that was set, for the inspector. */
  parts?: readonly InspectSection[];
  className?: string;
}) => {
  const scene = useMemo(() => buildCtScene(state), [state]);
  const inspection = useMemo(
    () => ({ title: "CT scanner", sections: [...inspectCt(state), ...deviceSections(state.devices), ...(parts ?? [])], raw: state }),
    [state, parts],
  );
  return <IsoSchematic scene={scene} className={className} minAspect={1.4} inspection={inspection} />;
};
