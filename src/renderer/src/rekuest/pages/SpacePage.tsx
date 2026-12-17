import { useDialog } from "@/core/dialogs/registry";
import { asDetailQueryRoute } from "@/core/layout/routes/DetailQueryRoute";
import { Sidebars } from "@/core/layout/Sidebars";
import { RekuestSpace } from "@/core/linkers";
import { type SpaceFragment, useSpaceQuery } from "@/rekuest/api/graphql";
import { useState } from "react";
import { RoomThings } from "../components/space/RoomThings";
import { SpaceStage } from "../components/space/SpaceStage";
import { createStageStore, StageStoreContext } from "../components/space/stageStore";
import { useStagedSpace } from "../components/space/useStagedRoom";
import { REKUEST_HELP } from "../help";

const Room = ({ space }: { space: SpaceFragment }) => {
  const [store] = useState(createStageStore);
  return (
    // Around the whole page: the sidebar is no child of its content, and shares the stage's selection and what was staged.
    <StageStoreContext.Provider value={store}>
      <StagedRoom space={space} store={store} />
    </StageStoreContext.Provider>
  );
};

/** The page over the room as it is drawn: the server's (live), with what was done on the stage and not saved laid over it. */
const StagedRoom = ({ space, store }: { space: SpaceFragment; store: ReturnType<typeof createStageStore> }) => {
  const { openDialog } = useDialog();
  const drawn = useStagedSpace(space);
  const room = space.reference ?? space.name;
  // What was added is selected and brought into view, ready to be moved where it belongs.
  const add = () => openDialog("addtospace", { space: space.id, onAdded: (agent) => store.getState().goTo(agent) });

  return (
    <RekuestSpace.ModelPage
      title={space.name}
      help={REKUEST_HELP.space}
      object={space}
      overlay
      pageActions={<RekuestSpace.ObjectButton alwaysShow object={space} />}
      sidebars={
        <Sidebars defaultTab="Things">
          <Sidebars.Tab label="Things">
            <RoomThings space={drawn} onAdd={add} />
          </Sidebars.Tab>
          <Sidebars.Tab label="Knowledge">
            <RekuestSpace.Knowledge object={space} />
          </Sidebars.Tab>
        </Sidebars>
      }
    >
      <SpaceStage space={drawn} server={space} room={room} onAdd={add} />
    </RekuestSpace.ModelPage>
  );
};

/** A room as a 3D stage: what stands in it, where it was left, for everyone. */
export const SpacePage = asDetailQueryRoute(useSpaceQuery, ({ data }) => <Room key={data.space.id} space={data.space} />);

export default SpacePage;
