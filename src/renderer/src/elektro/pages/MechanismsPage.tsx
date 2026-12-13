import { ElektroMechanism } from "@/core/linkers";
import { FilterClear, FilterPicker, FilterSearchField } from "@/core/ui/filter-bar";
import { parseAsString, parseAsStringLiteral, useQueryState } from "@/core/util/hooks/use-search-param-state";
import { useDebounce } from "@uidotdev/usehooks";
import { ArrowUpDown } from "lucide-react";
import { useMemo } from "react";
import { MechanismFilter, MechanismOrder, Ordering } from "../api/graphql";
import MechanismList from "../components/lists/MechanismList";
import { ELEKTRO_HELP } from "../help";

const Page = () => {
  const [search, setSearch] = useQueryState("search", parseAsString.withDefault(""));
  const [dir, setDir] = useQueryState("dir", parseAsStringLiteral(["ASC"] as const));
  const settled = useDebounce(search.trim(), 400);
  const filters: MechanismFilter = useMemo(() => (settled ? { search: settled } : {}), [settled]);
  const ordering: MechanismOrder[] = useMemo(
    () => [{ createdAt: dir === "ASC" ? Ordering.Asc : Ordering.Desc }],
    [dir],
  );

  return (
    <ElektroMechanism.ListPage title="Mechanisms" help={ELEKTRO_HELP.mechanisms}>
      <div className="flex flex-col gap-3 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <FilterSearchField
            value={search}
            onChange={(value) => setSearch(value || null)}
            placeholder="Search mechanisms…"
          />
          <FilterPicker
            icon={ArrowUpDown}
            label="Order"
            value={dir}
            onChange={(next) => setDir(next === "ASC" ? "ASC" : null)}
            defaultLabel="Newest first"
            options={[{ value: "ASC", label: "Oldest first" }]}
          />
          {(search || dir) && (
            <FilterClear
              onClear={() => {
                setSearch(null);
                setDir(null);
              }}
            />
          )}
        </div>
        <MechanismList filters={filters} ordering={ordering} />
      </div>
    </ElektroMechanism.ListPage>
  );
};

export default Page;
