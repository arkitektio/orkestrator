import { useMemo } from "react";
import type { DeviceLike } from "../MetadataChrome";
import { IsoSchematic } from "./IsoSchematic";
import { buildRigScene, inspectRig, type RigStateLike } from "./rigScene";
import { deviceSections } from "./SchematicInspector";

/** A recorded patch-clamp rig state, drawn (see `rigScene.ts`), with an inspect button. */
export const RigSchematic = ({
  state,
  className,
}: {
  state: RigStateLike & { devices?: readonly DeviceLike[] | null };
  className?: string;
}) => {
  const scene = useMemo(() => buildRigScene(state), [state]);
  const inspection = useMemo(
    () => ({ title: "Patch-clamp rig", sections: [...inspectRig(state), ...deviceSections(state.devices)], raw: state }),
    [state],
  );
  return <IsoSchematic scene={scene} className={className} minAspect={1.5} inspection={inspection} />;
};
