import { useMemo } from "react";
import type { DeviceLike } from "../MetadataChrome";
import { IsoSchematic } from "./IsoSchematic";
import { buildRigScene, inspectRig, type RigStateLike } from "./rigScene";
import { deviceSections, type InspectSection } from "./SchematicInspector";

/** A recorded patch-clamp rig state, drawn (see `rigScene.ts`), with an inspect button. */
export const RigSchematic = ({
  state,
  parts,
  className,
}: {
  state: RigStateLike & { devices?: readonly DeviceLike[] | null };
  /** Each part it was recorded with and how that was set, for the inspector. */
  parts?: readonly InspectSection[];
  className?: string;
}) => {
  const scene = useMemo(() => buildRigScene(state), [state]);
  const inspection = useMemo(
    () => ({ title: "Patch-clamp rig", sections: [...inspectRig(state), ...deviceSections(state.devices), ...(parts ?? [])], raw: state }),
    [state, parts],
  );
  return <IsoSchematic scene={scene} className={className} minAspect={1.5} inspection={inspection} />;
};
