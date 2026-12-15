import { useDialog } from "@/core/dialogs/registry";
import { MikroSetup } from "@/core/linkers";
import { FilterSearchField } from "@/core/ui/filter-bar";
import { PageAction } from "@/core/ui/page-action";
import { parseAsString, useQueryState } from "@/core/util/hooks/use-search-param-state";
import { useDebounce } from "@uidotdev/usehooks";
import { PlusIcon } from "lucide-react";
import { Ordering, useGetSetupsQuery } from "../api/graphql";
import { None } from "../components/knowledge/parts";
import { RegistryTable } from "../components/knowledge/RegistryTable";
import { hoursText } from "../components/schedule/scheduleTime";
import { MIKRO_HELP } from "../help";

const BY_NAME = [{ name: Ordering.Asc }];

/** The setups plans book: each machine, its category and its hours. */
const Page = () => {
  const { openDialog } = useDialog();
  const [search, setSearch] = useQueryState("search", parseAsString.withDefault(""));
  const settled = useDebounce(search.trim(), 400);
  const { data, loading } = useGetSetupsQuery({
    variables: { filters: settled ? { search: settled } : undefined, ordering: BY_NAME, pagination: { limit: 500 } },
  });
  return (
    <MikroSetup.ListPage
      title="Setups"
      help={MIKRO_HELP.setups}
      pageActions={
        <PageAction alwaysShow size="sm" icon={<PlusIcon className="h-4 w-4" />} onClick={() => openDialog("createsetup", {})}>
          New Setup
        </PageAction>
      }
    >
      <div className="flex flex-col gap-3 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <FilterSearchField value={search} onChange={(value) => setSearch(value || null)} placeholder="Search setups…" />
        </div>
        <RegistryTable
          loading={loading}
          rows={data?.setups}
          rowKey={(setup) => setup.id}
          empty={settled ? "No setup has that in its name." : "Nothing yet. Add the machines your protocols run on, then plan on them."}
          columns={[
            {
              key: "name",
              header: "Setup",
              cell: (setup) => (
                <MikroSetup.Smart object={setup}>
                  <MikroSetup.DetailLink object={setup} className="font-medium hover:underline">
                    {setup.name}
                  </MikroSetup.DetailLink>
                </MikroSetup.Smart>
              ),
            },
            { key: "category", header: "Category", cell: (setup) => setup.category ?? <None /> },
            { key: "hours", header: "Hours", cell: (setup) => (setup.hours ? hoursText(setup.hours.weekly) : <span className="text-muted-foreground">Any time</span>) },
            { key: "data", header: "Datasets", className: "w-24 text-right tabular-nums", cell: (setup) => setup.datasetCount },
          ]}
        />
      </div>
    </MikroSetup.ListPage>
  );
};

export default Page;
