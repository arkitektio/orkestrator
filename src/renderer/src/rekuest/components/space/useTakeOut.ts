import * as React from "react";
import type { SpaceFragment } from "../../api/graphql";
import { carriedBy } from "./stageMath";
import { useStageStoreApi } from "./stageStore";

/**
 * Take an agent out of the room, from the stage or the sidebar: staged, written by Save. What
 * sits on it goes with it, and is selected no more. `space` is the room as drawn.
 */
export const useTakeOut = (space: SpaceFragment) => {
  const store = useStageStoreApi();
  return React.useCallback(
    (agent: { id: string; name: string }) => {
      const { selected, select, stage } = store.getState();
      const gone = carriedBy(space.placements, agent.id);
      if (selected && gone.has(selected)) select(null);
      stage((edits) => ({ ...edits, removed: new Set(edits.removed).add(agent.id) }));
    },
    [space.placements, store],
  );
};
