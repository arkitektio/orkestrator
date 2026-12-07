import { useDialog } from "@/core/dialogs/registry";
import type { KulisseStoreFragment, LightpathGraphFragment } from "@/mikro/api/graphql";
import type { PathState } from "./lightPathModel";
import { LightPathSchematic } from "./LightPathSchematic";

/** The schematic as a panel shows it: a click opens the one in 3D. */
export const LightPathSpoke = ({
  graph,
  state,
  assets,
  title,
}: {
  graph: LightpathGraphFragment;
  state?: PathState;
  assets?: KulisseStoreFragment[];
  title?: string;
}) => {
  const { openDialog } = useDialog();
  return (
    <LightPathSchematic
      graph={graph}
      state={state}
      onExpand={() => openDialog("lightpath3d", { graph, state, assets, title }, { size: "large" })}
    />
  );
};
