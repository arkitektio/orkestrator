import { MikroMeasurementEvent } from "@/core/linkers";
import { FilterToggle } from "@/core/ui/filter-bar";
import { parseAsBoolean, useQueryState } from "@/core/util/hooks/use-search-param-state";
import { History } from "lucide-react";
import { useMemo } from "react";
import type { MeasurementEventFilter, MeasurementEventOrder } from "../api/graphql";
import { useKnowledgeFilters, useUrlPick } from "../components/knowledge/filters";
import { ProjectPicker, ProtocolPicker } from "../components/knowledge/pickers";
import { MeasurementEventList } from "../components/lists/KnowledgeLists";
import { MIKRO_HELP } from "../help";

const Page = () => {
  const protocol = useUrlPick("protocol");
  const project = useUrlPick("project");
  // Corrected and retracted records are hidden unless asked for.
  const [history, setHistory] = useQueryState("history", parseAsBoolean.withDefault(false));
  const { base, ordering, bar } = useKnowledgeFilters({
    placeholder: "Search measurements…",
    sorts: { start: "Acquired", createdAt: "Recorded" },
    defaultSort: "start",
    dates: "start",
    extra: {
      active: protocol.active || project.active || history,
      clear: () => {
        protocol.clear();
        project.clear();
        void setHistory(null);
      },
    },
  });
  const filters: MeasurementEventFilter = useMemo(
    () => ({
      ...base,
      ...(history ? {} : { current: true }),
      ...(protocol.value ? { protocol: protocol.value } : {}),
      ...(project.value ? { project: project.value } : {}),
    }),
    [base, history, protocol.value, project.value],
  );
  return (
    <MikroMeasurementEvent.ListPage title="Measurements" help={MIKRO_HELP.measurementEvents}>
      <div className="flex flex-col gap-3 p-3">
        {bar(
          <>
            <ProtocolPicker pick={protocol} />
            <ProjectPicker pick={project} />
            <FilterToggle pressed={history} onPressedChange={(next) => void setHistory(next || null)} icon={History}>
              With corrected
            </FilterToggle>
          </>,
        )}
        <MeasurementEventList filters={filters} ordering={ordering as MeasurementEventOrder[]} />
      </div>
    </MikroMeasurementEvent.ListPage>
  );
};

export default Page;
