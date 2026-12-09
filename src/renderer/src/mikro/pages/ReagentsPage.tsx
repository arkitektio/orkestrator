import { useDialog } from "@/core/dialogs/registry";
import { PageLayout } from "@/core/layout/PageLayout";
import { PageAction } from "@/core/ui/page-action";
import { PlusIcon } from "lucide-react";
import { useMemo } from "react";
import { type EntityKindFilter, type EntityKindOrder, KindCategory } from "../api/graphql";
import { useKnowledgeFilters } from "../components/knowledge/filters";
import { EntityKindList } from "../components/lists/KnowledgeLists";
import { MIKRO_HELP } from "../help";

/** Reagents: the antibodies, dyes, fluorescent proteins and compounds samples are treated with. */
const Page = () => {
  const { openDialog } = useDialog();
  const { base, ordering, bar } = useKnowledgeFilters({
    placeholder: "Search reagents…",
    sorts: { createdAt: "Date created", label: "Name", key: "Key" },
    defaultSort: "createdAt",
  });
  const filters: EntityKindFilter = useMemo(() => ({ ...base, category: [KindCategory.Reagent] }), [base]);
  return (
    <PageLayout
      title="Reagents"
      help={MIKRO_HELP.reagents}
      pageActions={
        <PageAction alwaysShow size="sm" icon={<PlusIcon className="h-4 w-4" />} onClick={() => openDialog("createreagent", {}, { size: "medium" })}>
          New Reagent
        </PageAction>
      }
    >
      <div className="flex flex-col gap-3 p-3">
        {bar()}
        <EntityKindList filters={filters} ordering={ordering as EntityKindOrder[]} />
      </div>
    </PageLayout>
  );
};

export default Page;
