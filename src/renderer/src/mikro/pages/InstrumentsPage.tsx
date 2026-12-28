import { MikroInstrument, MikroSetup } from "@/core/linkers";
import { FilterClear, FilterPicker, FilterSearchField, FilterToggle } from "@/core/ui/filter-bar";
import { parseAsBoolean, parseAsString, useQueryState } from "@/core/util/hooks/use-search-param-state";
import { useDebounce } from "@uidotdev/usehooks";
import { Microscope, Wrench } from "lucide-react";
import { useMemo } from "react";
import { InstrumentModality, Ordering, useGetInstrumentsQuery } from "../api/graphql";
import {
  DETECTORS,
  OBJECTIVES,
  SOURCES,
  elementsOf,
  instrumentTitle,
  modalityLabel,
  partCount,
  partNames,
  shortRef,
} from "../components/instrument/instrumentFacts";
import { None, When } from "../components/knowledge/parts";
import { RegistryTable } from "../components/knowledge/RegistryTable";
import { MIKRO_HELP } from "../help";

const Names = ({ names }: { names: string[] }) =>
  names.length > 0 ? <span className="break-words">{names.join(", ")}</span> : <None />;

const SORTS = Object.values(InstrumentModality).map((sort) => ({ value: sort as string, label: modalityLabel(sort) ?? "Something else" }));
const NEWEST_FIRST = [{ createdAt: Ordering.Desc }];

/**
 * Instruments are few: one table, newest first, searched by name or ref (the
 * search lives in the URL). A row without a name is told apart by what it holds.
 */
const Page = () => {
  const [search, setSearch] = useQueryState("search", parseAsString.withDefault(""));
  const [sort, setSort] = useQueryState("sort", parseAsString);
  const [alone, setAlone] = useQueryState("nosetup", parseAsBoolean.withDefault(false));
  const settled = useDebounce(search.trim(), 400);
  const filters = useMemo(
    () => ({
      ...(settled && { search: settled }),
      ...(sort && { modality: [sort as InstrumentModality] }),
      ...(alone && { ungrouped: true }),
    }),
    [settled, sort, alone],
  );
  const narrowed = !!search || !!sort || alone;
  const { data, loading } = useGetInstrumentsQuery({
    variables: {
      filters,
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
          <FilterPicker icon={Microscope} label="Sort" value={sort} onChange={(next) => setSort(next)} defaultLabel="Any sort" options={SORTS} />
          <FilterToggle icon={Wrench} pressed={alone} onPressedChange={(next) => setAlone(next || null)}>
            In no setup
          </FilterToggle>
          {narrowed && (
            <FilterClear
              onClear={() => {
                setSearch(null);
                setSort(null);
                setAlone(null);
              }}
            />
          )}
        </div>
        <RegistryTable
          loading={loading}
          rows={data?.instruments}
          rowKey={(instrument) => instrument.id}
          empty={
            narrowed
              ? "No instrument matches these filters."
              : "No instrument yet. One is stored when data arrives with the machine it was acquired on."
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
              key: "setup",
              header: "Setup",
              cell: ({ setup }) =>
                setup ? (
                  <MikroSetup.DetailLink object={setup} className="hover:underline">
                    {setup.name}
                  </MikroSetup.DetailLink>
                ) : (
                  <None />
                ),
            },
            {
              key: "objectives",
              header: "Objectives",
              cell: (instrument) => <Names names={partNames(elementsOf(instrument), OBJECTIVES)} />,
            },
            {
              key: "sources",
              header: "Light sources",
              cell: (instrument) => <Names names={partNames(elementsOf(instrument), SOURCES)} />,
            },
            {
              key: "detectors",
              header: "Detectors",
              cell: (instrument) => <Names names={partNames(elementsOf(instrument), DETECTORS)} />,
            },
            {
              key: "parts",
              header: "Parts",
              className: "w-16",
              cell: (instrument) => <span className="tabular-nums">{partCount(elementsOf(instrument))}</span>,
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
