import { MikroScalarDataset } from "@/core/linkers";
import { FilterToggle } from "@/core/ui/filter-bar";
import { parseAsBoolean, useQueryState } from "@/core/util/hooks/use-search-param-state";
import { History } from "lucide-react";
import { useMemo } from "react";
import type { ScalarDatasetFilter } from "../api/graphql";
import { useKnowledgeFilters } from "../components/knowledge/filters";
import { ScalarDatasetList } from "../components/lists/KnowledgeLists";
import { MIKRO_HELP } from "../help";

const Page = () => {
  const [history, setHistory] = useQueryState("history", parseAsBoolean.withDefault(false));
  const { base, bar } = useKnowledgeFilters({
    placeholder: "Search scalars…",
    sorts: { createdAt: "Date created" },
    defaultSort: "createdAt",
    extra: { active: history, clear: () => void setHistory(null) },
  });
  const filters: ScalarDatasetFilter = useMemo(() => ({ ...base, ...(history ? {} : { current: true }) }), [base, history]);
  return (
    <MikroScalarDataset.ListPage title="Scalars" help={MIKRO_HELP.scalarDatasets}>
      <div className="flex flex-col gap-3 p-3">
        {bar(
          <FilterToggle pressed={history} onPressedChange={(next) => void setHistory(next || null)} icon={History}>
            With corrected
          </FilterToggle>,
        )}
        <ScalarDatasetList filters={filters} />
      </div>
    </MikroScalarDataset.ListPage>
  );
};

export default Page;
