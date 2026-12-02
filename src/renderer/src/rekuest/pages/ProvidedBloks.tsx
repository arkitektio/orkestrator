import { RekuestBlok } from "@/core/linkers";
import BlokList from "../components/lists/BlokList";
import { REKUEST_HELP } from "../help";

/** The sources of the bloks apps' agents bring: they follow the registrations and are remixed, never edited. */
const Page = () => {
  return (
    <RekuestBlok.ListPage title={"App Blok Sources"}
      description="The BSX behind your App Bloks. Their agents keep it in step with what they register; remix a blok to make it your own." help={REKUEST_HELP.providedBloks}>
      <div className="p-3">
        <BlokList filters={{ provided: true }} />
      </div>
    </RekuestBlok.ListPage>
  );
};

export default Page;
