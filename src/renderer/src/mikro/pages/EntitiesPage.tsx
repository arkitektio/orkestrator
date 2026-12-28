import { useDialog } from "@/core/dialogs/registry";
import { MikroEntity } from "@/core/linkers";
import { PageAction } from "@/core/ui/page-action";
import { Droplet, PlusIcon, Tag } from "lucide-react";
import { useMemo } from "react";
import type { EntityFilter, EntityOrder } from "../api/graphql";
import { useKnowledgeFilters, useUrlPick } from "../components/knowledge/filters";
import { useMeasured } from "../components/knowledge/measured";
import {
  CategoryPicker,
  categoryOf,
  EntityPicker,
  KindPicker,
  ProjectPicker,
  ProtocolPicker,
  SPECIMEN_CATEGORIES,
  StoragePicker,
} from "../components/knowledge/pickers";
import { EntityList } from "../components/lists/KnowledgeLists";
import { MIKRO_HELP } from "../help";

const Page = () => {
  const { openDialog } = useDialog();
  const category = useUrlPick("category");
  const kind = useUrlPick("kind");
  const project = useUrlPick("project");
  const protocol = useUrlPick("protocol");
  // What it carries, through any chain of BEARS: the lots with Alexa 488 on them.
  const carries = useUrlPick("carries");
  // Where it is: its own placement, else that of the nearest thing it is part of.
  const storage = useUrlPick("storedIn");
  // What it is in: the parts of a specimen, at any depth (a slice's cells, a mouse's slices).
  const within = useUrlPick("within");
  const measured = useMeasured();
  const picks = [category, kind, project, protocol, carries, storage, within];
  const { base, ordering, bar } = useKnowledgeFilters({
    placeholder: "Search entities…",
    sorts: { createdAt: "Date created", name: "Name", lastMeasured: "Last measured" },
    defaultSort: "createdAt",
    extra: {
      active: measured.extra.active || picks.some((pick) => pick.active),
      clear: () => {
        picks.forEach((pick) => pick.clear());
        measured.extra.clear();
      },
    },
  });
  const picked = categoryOf(category.value);
  const filters: EntityFilter = useMemo(
    () => ({
      ...base,
      ...measured.filter,
      ...(picked ? { category: [picked] } : {}),
      ...(kind.value ? { kind: kind.value } : {}),
      ...(project.value ? { project: { project: project.value, inherited: true } } : {}),
      ...(protocol.value ? { underwent: { protocol: protocol.value } } : {}),
      ...(carries.value ? { carries: carries.value } : {}),
      ...(storage.value ? { storedIn: { storage: storage.value, deep: true } } : {}),
      ...(within.value ? { partOf: { entity: within.value } } : {}),
    }),
    [base, measured.filter, picked, kind.value, project.value, protocol.value, carries.value, storage.value, within.value],
  );

  return (
    <MikroEntity.ListPage
      title="Entities"
      help={MIKRO_HELP.entities}
      pageActions={
        <>
          <PageAction alwaysShow size="sm" icon={<Tag className="h-4 w-4" />} onClick={() => openDialog("createentitykind", {}, { size: "medium" })}>
            New Kind
          </PageAction>
          <PageAction
            alwaysShow
            size="sm"
            icon={<PlusIcon className="h-4 w-4" />}
            onClick={() => openDialog("createmikroentity", kind.value ? { kind: kind.value } : {}, { size: "medium" })}
          >
            New Entity
          </PageAction>
        </>
      }
    >
      <div className="flex flex-col gap-3 p-3">
        {bar(
          <>
            <CategoryPicker
              pick={{
                value: category.value,
                // A kind belongs to one category: a new category drops it.
                set: (next) => {
                  category.set(next);
                  kind.clear();
                },
              }}
            />
            <KindPicker pick={kind} category={picked} />
            <ProjectPicker pick={project} />
            <ProtocolPicker pick={protocol} defaultLabel="Underwent anything" />
            <KindPicker pick={carries} label="Carries" defaultLabel="Carries anything" icon={Droplet} />
            <StoragePicker pick={storage} />
            <EntityPicker pick={within} category={SPECIMEN_CATEGORIES} label="Contained by" defaultLabel="In anything" />
            {measured.pills}
          </>,
        )}
        <EntityList filters={filters} ordering={ordering as EntityOrder[]} />
      </div>
    </MikroEntity.ListPage>
  );
};

export default Page;
