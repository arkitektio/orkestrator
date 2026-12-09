import { MikroInstrument } from "@/core/linkers";
import { FilterSearchField } from "@/core/ui/filter-bar";
import { parseAsString, useQueryState } from "@/core/util/hooks/use-search-param-state";
import { useDebounce } from "@uidotdev/usehooks";
import { Ordering, useGetInstrumentsQuery } from "../api/graphql";
import {
  DETECTORS,
  OBJECTIVES,
  SOURCES,
  instrumentTitle,
  partCount,
  partNames,
  shortRef,
} from "../components/instrument/instrumentFacts";
import { None, When } from "../components/knowledge/parts";
import { RegistryTable } from "../components/knowledge/RegistryTable";
import { MIKRO_HELP } from "../help";

const Names = ({ names }: { names: string[] }) =>
  names.length > 0 ? <span className="break-words">{names.join(", ")}</span> : <None />;

const NEWEST_FIRST = [{ createdAt: Ordering.Desc }];

/**
 * Instruments are few: one table, newest first, searched by name or ref (the
 * search lives in the URL). A row without a name is told apart by what it holds.
 */
const Page = () => {
  const [search, setSearch] = useQueryState("search", parseAsString.withDefault(""));
  const settled = useDebounce(search.trim(), 400);
  const { data, loading } = useGetInstrumentsQuery({
    variables: {
      filters: settled ? { search: settled } : undefined,
      ordering: NEWEST_FIRST,
      pagination: { limit: 200 },
    },
  });
  return (
    <MikroInstrument.ListPage title="Instruments" help={MIKRO_HELP.instruments}>
      <div className="flex flex-col gap-3 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <FilterSearchField
            value={search}
            onChange={(value) => setSearch(value || null)}
            placeholder="Search instruments…"
          />
        </div>
        <RegistryTable
          loading={loading}
          rows={data?.instruments}
          rowKey={(instrument) => instrument.id}
          empty={
            settled
              ? "No instrument has that in its name or ref."
              : "No instrument yet. One is stored when data arrives with the microscope it was acquired on."
          }
          columns={[
            {
              key: "name",
              header: "Instrument",
              cell: (instrument) => (
                <MikroInstrument.Smart object={instrument}>
                  <MikroInstrument.DetailLink object={instrument} className="font-medium hover:underline">
                    {instrumentTitle(instrument)}
                  </MikroInstrument.DetailLink>
                  {/* A named one keeps its ref in sight: two rooms can hold the same model. */}
                  {instrument.name && (
                    <span className="ml-2 font-mono text-xs text-muted-foreground">{shortRef(instrument.ref)}</span>
                  )}
                </MikroInstrument.Smart>
              ),
            },
            {
              key: "objectives",
              header: "Objectives",
              cell: (instrument) => <Names names={partNames(instrument.graph.elements, OBJECTIVES)} />,
            },
            {
              key: "sources",
              header: "Light sources",
              cell: (instrument) => <Names names={partNames(instrument.graph.elements, SOURCES)} />,
            },
            {
              key: "detectors",
              header: "Detectors",
              cell: (instrument) => <Names names={partNames(instrument.graph.elements, DETECTORS)} />,
            },
            {
              key: "parts",
              header: "Parts",
              className: "w-16",
              cell: (instrument) => <span className="tabular-nums">{partCount(instrument.graph.elements)}</span>,
            },
            {
              key: "datasets",
              header: "Datasets",
              className: "w-20",
              cell: (instrument) => <span className="tabular-nums">{instrument.datasetCount.toLocaleString()}</span>,
            },
            {
              key: "stored",
              header: "Stored",
              className: "w-28",
              cell: (instrument) => <When at={instrument.createdAt} />,
            },
          ]}
        />
      </div>
    </MikroInstrument.ListPage>
  );
};

export default Page;
