import { DokumentsFile } from "@/core/linkers";
import { FilterToggle } from "@/core/ui/filter-bar";
import { parseAsBoolean, useQueryState } from "@/core/util/hooks/use-search-param-state";
import { Archive } from "lucide-react";
import FileList from "../components/lists/FileList";

const ARCHIVED = { archived: true };

const Page = () => {
  const [archived, setArchived] = useQueryState("archived", parseAsBoolean.withDefault(false));
  return (
    <DokumentsFile.ListPage title="Files">
      <div className="flex flex-wrap items-center gap-2 px-3 pt-3">
        <FilterToggle pressed={archived} onPressedChange={(next) => setArchived(next || null)} icon={Archive}>
          Archived
        </FilterToggle>
      </div>
      <div className="p-3">
        <FileList filters={archived ? ARCHIVED : undefined} />
      </div>
    </DokumentsFile.ListPage>
  );
};

export default Page;
