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
  instrument,
}: {
  graph: LightpathGraphFragment;
  state?: PathState;
  assets?: KulisseStoreFragment[];
  title?: string;
  /** The instrument this is a part of, for the 3D view's way to its page. Left out on that page. */
  instrument?: { id: string; ref: string } | null;
}) => {
  const { openDialog } = useDialog();
  return (
    <LightPathSchematic
      graph={graph}
      state={state}
      onExpand={() => openDialog("lightpath3d", { graph, state, assets, title, instrument }, { size: "large" })}
    />
  );
};
