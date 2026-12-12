import { MikroEvent } from "@/core/linkers";
import { useMemo } from "react";
import type { EventFilter, EventOrder } from "../api/graphql";
import { useKnowledgeFilters, useUrlPick } from "../components/knowledge/filters";
import { EventCategoryPicker, eventCategoryOf, ProjectPicker, ProtocolPicker } from "../components/knowledge/pickers";
import { EventList } from "../components/lists/KnowledgeLists";
import { MIKRO_HELP } from "../help";

const Page = () => {
  const category = useUrlPick("category");
  const protocol = useUrlPick("protocol");
  const project = useUrlPick("project");
  const { base, ordering, bar } = useKnowledgeFilters({
    placeholder: "Search events…",
    sorts: { start: "Happened", createdAt: "Recorded" },
    defaultSort: "start",
    dates: "start",
    extra: {
      active: category.active || protocol.active || project.active,
      clear: () => {
        category.clear();
        protocol.clear();
        project.clear();
      },
    },
  });
  const filters: EventFilter = useMemo(() => {
    const picked = eventCategoryOf(category.value);
    return {
      ...base,
      ...(picked ? { category: [picked] } : {}),
      ...(protocol.value ? { protocol: protocol.value } : {}),
      ...(project.value ? { project: project.value } : {}),
    };
  }, [base, category.value, protocol.value, project.value]);
  return (
    <MikroEvent.ListPage title="Events" help={MIKRO_HELP.events}>
      <div className="flex flex-col gap-3 p-3">
        {bar(
          <>
            <EventCategoryPicker pick={category} />
            <ProtocolPicker pick={protocol} />
            <ProjectPicker pick={project} />
          </>,
        )}
        <EventList filters={filters} ordering={ordering as EventOrder[]} />
      </div>
    </MikroEvent.ListPage>
  );
};

export default Page;
