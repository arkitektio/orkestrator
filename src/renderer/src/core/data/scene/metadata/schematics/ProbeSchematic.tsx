import { useMemo } from "react";
import { IsoSchematic } from "./IsoSchematic";
import { buildProbeScene, inspectProbe, type ProbeStateLike } from "./probeScene";
import type { InspectSection } from "./SchematicInspector";

/** A probe as it recorded something, drawn (see `probeScene.ts`), with an inspect button. */
export const ProbeSchematic = ({
  state,
  parts,
  className,
}: {
  state: ProbeStateLike;
  /** Each part it was recorded with and how that was set, for the inspector. */
  parts?: readonly InspectSection[];
  className?: string;
}) => {
  const scene = useMemo(() => buildProbeScene(state), [state]);
  const inspection = useMemo(
    () => ({ title: "Probe", sections: [...inspectProbe(state), ...(parts ?? [])], raw: state }),
    [state, parts],
  );
  return <IsoSchematic scene={scene} className={className} minAspect={1.4} inspection={inspection} />;
};
