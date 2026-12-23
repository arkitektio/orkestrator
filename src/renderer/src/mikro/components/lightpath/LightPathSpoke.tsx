import { useDialog } from "@/core/dialogs/registry";
import type { KulisseStoreFragment, LightpathGraphFragment } from "@/mikro/api/graphql";
import { useMemo } from "react";
import { fromGraph, type DrawnPath, type PathState } from "./lightPathModel";
import { LightPathSchematic } from "./LightPathSchematic";

type Around = {
  assets?: KulisseStoreFragment[];
  title?: string;
  /** The instrument this is a part of, for the 3D view's way to its page. Left out on that page. */
  instrument?: { id: string; ref: string } | null;
};

/** The schematic as a panel shows it: a click opens the one in 3D. */
export const LightPathSpoke = ({ path, assets, title, instrument }: Around & { path: DrawnPath }) => {
  const { openDialog } = useDialog();
  return (
    <LightPathSchematic
      path={path}
      onExpand={() => openDialog("lightpath3d", { path, assets, title, instrument }, { size: "large" })}
    />
  );
};

/** The same of an instrument's graph, and how it was set where the path was recorded. */
export const GraphLightPathSpoke = ({
  graph,
  state,
  ...around
}: Around & { graph: LightpathGraphFragment; state?: PathState }) => {
  const path = useMemo(() => fromGraph(graph, state), [graph, state]);
  return <LightPathSpoke path={path} {...around} />;
};
