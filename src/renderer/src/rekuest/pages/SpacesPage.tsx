import { useDialog } from "@/core/dialogs/registry";
import { RekuestSpace } from "@/core/linkers";
import { Button } from "@/core/ui/button";
import { Plus } from "lucide-react";
import SpacesList from "../components/lists/SpacesList";
import { REKUEST_HELP } from "../help";

/** The rooms of the organization: made by hand (New space), or the first time someone kept where a device stands in one. */
const Page = () => {
  const { openDialog } = useDialog();
  return (
    <RekuestSpace.ListPage
      help={REKUEST_HELP.spaces}
      title={"Spaces"}
      pageActions={
        <Button size="sm" variant="outline" className="h-8" onClick={() => openDialog("createspace", {})}>
          <Plus className="mr-1 size-4" />
          New space
        </Button>
      }
    >
      <div className="p-3">
        <SpacesList />
      </div>
    </RekuestSpace.ListPage>
  );
};

export default Page;
