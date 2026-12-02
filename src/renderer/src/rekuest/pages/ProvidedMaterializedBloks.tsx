import { useDialog } from "@/core/dialogs/registry";
import { RekuestMaterializedBlok } from "@/core/linkers";
import { PageAction } from "@/core/ui/page-action";
import { Shuffle } from "lucide-react";
import MaterializedBlokList from "../components/lists/MaterializedBlokList";
import { REKUEST_HELP } from "../help";

/** App bloks: the bloks agents bring along, each kept by its agent. Remixed, never edited in place. */
const Page = () => {
  const { openDialog } = useDialog();
  return (
    <RekuestMaterializedBlok.ListPage
      help={REKUEST_HELP.providedMaterializedBloks}
      title={"App Bloks"}
      description="The bloks your apps bring along: each agent keeps its own, in step with what it registers. Remix them into bloks of your own."
      pageActions={
        <PageAction alwaysShow size="sm" icon={<Shuffle className="h-4 w-4" />} onClick={() => openDialog("remixblok", {})}>
          Remix…
        </PageAction>
      }
    >
      <div className="p-3">
        <MaterializedBlokList filters={{ provided: true }} />
      </div>
    </RekuestMaterializedBlok.ListPage>
  );
};

export default Page;
