import { useDialog } from "@/core/dialogs/registry";
import { MikroStorage } from "@/core/linkers";
import { FilterSearchField } from "@/core/ui/filter-bar";
import { PageAction } from "@/core/ui/page-action";
import { parseAsString, useQueryState } from "@/core/util/hooks/use-search-param-state";
import { useDebounce } from "@uidotdev/usehooks";
import { LayoutTemplate, PlusIcon } from "lucide-react";
import { Ordering, useGetStoragesQuery } from "../api/graphql";
import { None } from "../components/knowledge/parts";
import { RegistryTable } from "../components/knowledge/RegistryTable";
import { conditionsText, fillText, layoutText, pathText } from "../components/storage/storageFacts";
import { MIKRO_HELP } from "../help";

const BY_NAME = [{ name: Ordering.Asc }];

/**
 * Storage, from the top of the tree: the rooms and freezers in no other. A
 * search looks through the whole tree and says where each hit sits.
 */
const Page = () => {
  const { openDialog } = useDialog();
  const [search, setSearch] = useQueryState("search", parseAsString.withDefault(""));
  const settled = useDebounce(search.trim(), 400);
  const { data, loading } = useGetStoragesQuery({
    variables: { filters: settled ? { search: settled } : { root: true }, ordering: BY_NAME, pagination: { limit: 500 } },
  });
  return (
    <MikroStorage.ListPage
      title="Storage"
      help={MIKRO_HELP.storages}
      pageActions={
        <>
          <PageAction size="sm" icon={<LayoutTemplate className="h-4 w-4" />} onClick={() => openDialog("createstoragetype", {})}>
            New Type
          </PageAction>
          <PageAction alwaysShow size="sm" icon={<PlusIcon className="h-4 w-4" />} onClick={() => openDialog("createstorage", {})}>
            New Storage
          </PageAction>
        </>
      }
    >
      <div className="flex flex-col gap-3 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <FilterSearchField value={search} onChange={(value) => setSearch(value || null)} placeholder="Search storage…" />
        </div>
        <RegistryTable
          loading={loading}
          rows={data?.storages}
          rowKey={(storage) => storage.id}
          empty={settled ? "No storage has that in its name." : "Nothing yet. Add the freezers and rooms things are kept in, then the racks and boxes inside them."}
          columns={[
            {
              key: "name",
              header: "Storage",
              cell: (storage) => (
                <MikroStorage.Smart object={storage}>
                  <MikroStorage.DetailLink object={storage} className="font-medium hover:underline">
                    {storage.name}
                  </MikroStorage.DetailLink>
                  {/* A hit deep in the tree says where it is. */}
                  {storage.path.length > 1 && <span className="ml-2 text-xs text-muted-foreground">in {pathText(storage.path.slice(0, -1))}</span>}
                </MikroStorage.Smart>
              ),
            },
            { key: "type", header: "Type", cell: (storage) => storage.type?.name ?? <None /> },
            { key: "layout", header: "Slots", className: "w-32", cell: (storage) => layoutText(storage.layout) ?? <None /> },
            { key: "kept", header: "Kept at", cell: (storage) => conditionsText(storage.conditions) ?? <None /> },
            { key: "holds", header: "Holds", className: "w-24 text-right tabular-nums", cell: (storage) => fillText(storage) },
          ]}
        />
      </div>
    </MikroStorage.ListPage>
  );
};

export default Page;
