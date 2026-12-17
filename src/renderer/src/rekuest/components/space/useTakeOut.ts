import { reportErrorAs } from "@/core/notify";
import * as React from "react";
import type { SpaceFragment } from "../../api/graphql";
import { carriedBy } from "./stageMath";
import { useStageStoreApi } from "./stageStore";
import { useRoomPlacing } from "./useRoomPlacing";

/** Take an agent out of the room, from the stage or the sidebar. What sits on it goes with it, and is selected no more. */
export const useTakeOut = (space: SpaceFragment, room: string) => {
  const { takeOut } = useRoomPlacing(space.id, room);
  const store = useStageStoreApi();
  return React.useCallback(
    (agent: { id: string; name: string }) => {
      const { takenOut, selected, select } = store.getState();
      const gone = carriedBy(space.placements, agent.id);
      gone.forEach((id) => takenOut.add(id));
      if (selected && gone.has(selected)) select(null);
      void takeOut(agent.id).catch(reportErrorAs(`Couldn't take ${agent.name} out`));
    },
    [space.placements, store, takeOut],
  );
};
