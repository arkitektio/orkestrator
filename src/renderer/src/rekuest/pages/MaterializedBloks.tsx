import { useDialog } from "@/core/dialogs/registry";
import { RekuestMaterializedBlok } from "@/core/linkers";
import { PageAction } from "@/core/ui/page-action";
import { FileUp, Plus } from "lucide-react";
import { useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import MaterializedBlokList from "../components/lists/MaterializedBlokList";
import { REKUEST_HELP } from "../help";

/**
 * The bloks people installed: what they open and use. A new one starts in
 * the New blok dialog (remixed from what agents bring, built from agents, or
 * empty), or comes from a file someone exported. `?new` opens that dialog,
 * which is where the palette's New Blok lands.
 */
const Page = () => {
  const { openDialog } = useDialog();
  const [params, setParams] = useSearchParams();
  const asked = params.has("new");
  useEffect(() => {
    if (!asked) return;
    setParams((now) => {
      now.delete("new");
      return now;
    }, { replace: true });
    openDialog("remixblok", {});
  }, [asked, openDialog, setParams]);

  return (
    <RekuestMaterializedBlok.ListPage
      help={REKUEST_HELP.materializedBloks}
      title={"Bloks"}
      description="Interfaces running on your agents: their values are live and their controls act."
      pageActions={
        <>
          <PageAction size="sm" variant="ghost" icon={<FileUp className="h-4 w-4" />} onClick={() => openDialog("installblokfile", {})}>
            Install from file…
          </PageAction>
          <PageAction alwaysShow size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => openDialog("remixblok", {})}>
            New Blok…
          </PageAction>
        </>
      }
    >
      <div className="p-3">
        <MaterializedBlokList filters={{ provided: false }} />
      </div>
    </RekuestMaterializedBlok.ListPage>
  );
};

export default Page;
