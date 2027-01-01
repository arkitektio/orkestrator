import { useDialog } from "@/core/dialogs/registry";
import type { KulisseStoreFragment, LightpathGraphFragment } from "@/mikro/api/graphql";
import { useMemo } from "react";
import { fromGraph, type DrawnPath } from "./lightPathModel";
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

/** The same of an instrument's graph. */
export const GraphLightPathSpoke = ({
  graph,
  parts,
  ...around
}: Around & { graph: LightpathGraphFragment; parts?: readonly { id: string; key: string }[] }) => {
  const path = useMemo(() => fromGraph(graph, parts), [graph, parts]);
  return <LightPathSpoke path={path} {...around} />;
};
