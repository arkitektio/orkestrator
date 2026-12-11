import { MikroMeasurementEvent } from "@/core/linkers";
import { useMemo } from "react";
import type { MeasurementEventFilter, MeasurementEventOrder } from "../api/graphql";
import { useKnowledgeFilters, useUrlPick } from "../components/knowledge/filters";
import { ProjectPicker, ProtocolPicker } from "../components/knowledge/pickers";
import { MeasurementEventList } from "../components/lists/KnowledgeLists";
import { MIKRO_HELP } from "../help";

const Page = () => {
  const protocol = useUrlPick("protocol");
  const project = useUrlPick("project");
  const { base, ordering, bar } = useKnowledgeFilters({
    placeholder: "Search measurements…",
    sorts: { start: "Acquired", createdAt: "Recorded" },
    defaultSort: "start",
    dates: "start",
    extra: {
      active: protocol.active || project.active,
      clear: () => {
        protocol.clear();
        project.clear();
      },
    },
  });
  const filters: MeasurementEventFilter = useMemo(
    () => ({
      ...base,
      ...(protocol.value ? { protocol: protocol.value } : {}),
      ...(project.value ? { project: project.value } : {}),
    }),
    [base, protocol.value, project.value],
  );
  return (
    <MikroMeasurementEvent.ListPage title="Measurements" help={MIKRO_HELP.measurementEvents}>
      <div className="flex flex-col gap-3 p-3">
        {bar(
          <>
            <ProtocolPicker pick={protocol} />
            <ProjectPicker pick={project} />
          </>,
        )}
        <MeasurementEventList filters={filters} ordering={ordering as MeasurementEventOrder[]} />
      </div>
    </MikroMeasurementEvent.ListPage>
  );
};

export default Page;
