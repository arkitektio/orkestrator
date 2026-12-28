import { QueryError } from "@/core/layout/fallbacks/ErrorPage";
import { MikroPart } from "@/core/linkers";
import { reportErrorAs } from "@/core/notify";
import { Button } from "@/core/ui/button";
import { FilterClear, FilterPicker, FilterSearchField } from "@/core/ui/filter-bar";
import { parseAsString, useQueryState } from "@/core/util/hooks/use-search-param-state";
import { useDebounce } from "@uidotdev/usehooks";
import { Cog } from "lucide-react";
import { useMemo, useState } from "react";
import { InstrumentElementKind, Ordering, type PartFilter, useGetPartsQuery } from "../api/graphql";
import { kindLabel, partMake } from "../components/instrument/instrumentFacts";
import { nominalLine, partTitle } from "../components/instrument/partFacts";
import { PartIcon } from "../components/instrument/PartTile";
import { None } from "../components/knowledge/parts";
import { RegistryTable } from "../components/knowledge/RegistryTable";
import { MIKRO_HELP } from "../help";

const PAGE = 50;
const NEWEST_FIRST = [{ createdAt: Ordering.Desc }];
/** What is no part of an instrument, and the two kinds that are a whole one. */
const KINDS = [...Object.values(InstrumentElementKind).filter((kind) => kind !== InstrumentElementKind.Sample), "BODY", "SCHEMATIC"]
  .map((kind) => ({ value: kind as string, label: kindLabel(kind) }))
  .sort((a, b) => a.label.localeCompare(b.label));
/** A light path's word for a camera is another: a part may have been keyed with either. */
const spelled = (kind: string) => (kind === "CAMERA" ? ["CAMERA", "CCD"] : [kind]);

/** Every part known, each once whatever instruments have it; the filters live in the URL. */
const Page = () => {
  const [search, setSearch] = useQueryState("search", parseAsString.withDefault(""));
  const [kind, setKind] = useQueryState("kind", parseAsString);
  const settled = useDebounce(search.trim(), 400);
  // Merged ones are found under the part they were merged into.
  const filters = useMemo<PartFilter>(() => ({ standing: true, ...(settled && { search: settled }), ...(kind && { kinds: spelled(kind) }) }), [settled, kind]);
  const { data, previousData, loading, error, refetch, fetchMore } = useGetPartsQuery({
    variables: { filters, ordering: NEWEST_FIRST, pagination: { limit: PAGE, offset: 0 } },
  });
  // The filters whose last page came back short: there is no more of them.
  const [ended, setEnded] = useState<PartFilter | null>(null);
  const [adding, setAdding] = useState(false);
  const parts = (data ?? previousData)?.parts;
  const hasMore = !!data && data.parts.length > 0 && data.parts.length % PAGE === 0 && ended !== filters;

  const showMore = () => {
    setAdding(true);
    void fetchMore({
      variables: { pagination: { limit: PAGE, offset: data?.parts.length ?? 0 } },
      updateQuery: (previous, { fetchMoreResult }) => ({ ...previous, parts: [...previous.parts, ...fetchMoreResult.parts] }),
    })
      .then((result) => {
        if ((result.data?.parts.length ?? 0) < PAGE) setEnded(filters);
      })
      .catch(reportErrorAs("Couldn't load more parts"))
      .finally(() => setAdding(false));
  };

  return (
    <MikroPart.ListPage title="Parts" help={MIKRO_HELP.parts}>
      <div className="flex flex-col gap-3 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <FilterSearchField value={search} onChange={(value) => setSearch(value || null)} placeholder="Search parts…" />
          <FilterPicker icon={Cog} label="Kind" value={kind} onChange={(next) => setKind(next)} defaultLabel="Any kind" options={KINDS} searchable />
          {(search || kind) && (
            <FilterClear
              onClear={() => {
                setSearch(null);
                setKind(null);
              }}
            />
          )}
        </div>
        {error && !parts ? (
          <QueryError error={error} onRetry={() => void refetch()} />
        ) : (
          <RegistryTable
            loading={loading}
            rows={parts}
            rowKey={(part) => part.id}
            empty={settled || kind ? "No part matches these filters." : "No part yet. One is stored when data arrives with the hardware it was acquired on."}
            columns={[
              {
                key: "name",
                header: "Part",
                cell: (part) => (
                  <MikroPart.Smart object={part}>
                    <MikroPart.DetailLink object={part} className="inline-flex items-center gap-2 font-medium hover:underline">
                      <PartIcon kind={part.kind} />
                      {partTitle(part)}
                    </MikroPart.DetailLink>
                  </MikroPart.Smart>
                ),
              },
              { key: "kind", header: "Kind", className: "w-36", cell: (part) => <span className="text-muted-foreground">{kindLabel(part.kind)}</span> },
              { key: "make", header: "Make", cell: (part) => partMake(part) ?? <None /> },
              {
                key: "known",
                header: "Known of it",
                cell: (part) => {
                  const line = nominalLine(part.nominal);
                  return line ? <span className="text-xs text-muted-foreground">{line}</span> : <None />;
                },
              },
              {
                key: "serial",
                header: "Serial no.",
                className: "w-32",
                cell: ({ serialNumber }) => (serialNumber ? <span className="font-mono text-xs">{serialNumber}</span> : <None />),
              },
            ]}
          />
        )}
        {hasMore && (
          <Button variant="outline" size="sm" className="self-center" disabled={adding} onClick={showMore}>
            {adding ? "Loading…" : "Show more"}
          </Button>
        )}
      </div>
    </MikroPart.ListPage>
  );
};

export default Page;
