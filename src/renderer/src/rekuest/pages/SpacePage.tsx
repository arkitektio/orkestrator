import { useDialog } from "@/core/dialogs/registry";
import { asDetailQueryRoute } from "@/core/layout/routes/DetailQueryRoute";
import { Sidebars } from "@/core/layout/Sidebars";
import { RekuestSpace } from "@/core/linkers";
import { type SpaceFragment, useSpaceQuery } from "@/rekuest/api/graphql";
import { useState } from "react";
import { RoomThings } from "../components/space/RoomThings";
import { SpaceStage } from "../components/space/SpaceStage";
import { createStageStore, StageStoreContext } from "../components/space/stageStore";
import { REKUEST_HELP } from "../help";

const Room = ({ space }: { space: SpaceFragment }) => {
  const { openDialog } = useDialog();
  const [store] = useState(createStageStore);
  const room = space.reference ?? space.name;
  // What was added is selected and brought into view, ready to be moved where it belongs.
  const add = () => openDialog("addtospace", { space: space.id, onAdded: (agent) => store.getState().goTo(agent) });

  return (
    // Around the whole page: the sidebar is no child of its content, and shares the stage's selection.
    <StageStoreContext.Provider value={store}>
      <RekuestSpace.ModelPage
        title={space.name}
        help={REKUEST_HELP.space}
        object={space}
        overlay
        pageActions={<RekuestSpace.ObjectButton alwaysShow object={space} />}
        sidebars={
          <Sidebars defaultTab="Things">
            <Sidebars.Tab label="Things">
              <RoomThings space={space} room={room} onAdd={add} />
            </Sidebars.Tab>
            <Sidebars.Tab label="Knowledge">
              <RekuestSpace.Knowledge object={space} />
            </Sidebars.Tab>
          </Sidebars>
        }
      >
        <SpaceStage space={space} room={room} onAdd={add} />
      </RekuestSpace.ModelPage>
    </StageStoreContext.Provider>
  );
};

/** A room as a 3D stage: what stands in it, where it was left, for everyone. */
export const SpacePage = asDetailQueryRoute(useSpaceQuery, ({ data }) => <Room key={data.space.id} space={data.space} />);

export default SpacePage;
