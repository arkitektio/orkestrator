import { useDialog } from "@/core/dialogs/registry";
import { MikroProject } from "@/core/linkers";
import { FilterToggle } from "@/core/ui/filter-bar";
import { PageAction } from "@/core/ui/page-action";
import { parseAsBoolean, useQueryState } from "@/core/util/hooks/use-search-param-state";
import { Pin, PlusIcon } from "lucide-react";
import { useMemo } from "react";
import type { ProjectFilter, ProjectOrder } from "../api/graphql";
import { useKnowledgeFilters } from "../components/knowledge/filters";
import { ProjectList } from "../components/lists/KnowledgeLists";
import { MIKRO_HELP } from "../help";

const Page = () => {
  const { openDialog } = useDialog();
  const [pinned, setPinned] = useQueryState("pinned", parseAsBoolean.withDefault(false));
  const { base, ordering, bar } = useKnowledgeFilters({
    placeholder: "Search projects…",
    sorts: { createdAt: "Date created", name: "Name" },
    defaultSort: "createdAt",
    extra: { active: pinned, clear: () => void setPinned(null) },
  });
  const filters: ProjectFilter = useMemo(() => ({ ...base, ...(pinned ? { pinned: true } : {}) }), [base, pinned]);
  return (
    <MikroProject.ListPage
      title="Projects"
      help={MIKRO_HELP.projects}
      pageActions={
        <PageAction alwaysShow size="sm" icon={<PlusIcon className="h-4 w-4" />} onClick={() => openDialog("createmikroproject", {}, { size: "large" })}>
          New Project
        </PageAction>
      }
    >
      <div className="flex flex-col gap-3 p-3">
        {bar(
          <FilterToggle pressed={pinned} onPressedChange={(next) => void setPinned(next || null)} icon={Pin}>
            Pinned
          </FilterToggle>,
        )}
        <ProjectList filters={filters} ordering={ordering as ProjectOrder[]} />
      </div>
    </MikroProject.ListPage>
  );
};

export default Page;
