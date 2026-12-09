import { MikroArrayDataset } from "@/core/linkers";
import { Button } from "@/core/ui/button";
import { ErrorNote } from "@/core/ui/error-note";
import { useState } from "react";
import { useGetInstrumentDatasetsQuery } from "../../api/graphql";
import { formatShape } from "../../specs";
import { None, Panel, When } from "../knowledge/parts";
import { RegistryTable } from "../knowledge/RegistryTable";

const PAGE = 25;

/**
 * What was acquired on an instrument, newest first: the datasets with a
 * microscope state that names it. Its own query, a page at a time. Renders
 * nothing for an instrument nothing was acquired on.
 */
export const InstrumentDatasets = ({ instrument }: { instrument: { id: string; datasetCount: number } }) => {
  const [more, setMore] = useState(false);
  const { data, error, loading, fetchMore } = useGetInstrumentDatasetsQuery({
    variables: { id: instrument.id, pagination: { limit: PAGE, offset: 0 } },
    skip: instrument.datasetCount === 0,
  });
  if (instrument.datasetCount === 0) return null;

  const rows = data?.instrument.datasets;
  const total = data?.instrument.datasetCount ?? instrument.datasetCount;

  const loadMore = async () => {
    if (!rows) return;
    setMore(true);
    try {
      await fetchMore({
        variables: { pagination: { limit: PAGE, offset: rows.length } },
        updateQuery: (previous, { fetchMoreResult }) => ({
          ...previous,
          instrument: {
            ...fetchMoreResult.instrument,
            datasets: [...previous.instrument.datasets, ...fetchMoreResult.instrument.datasets],
          },
        }),
      });
    } finally {
      setMore(false);
    }
  };

  return (
    <Panel title="Acquired on it" count={total} flush>
      {error ? (
        <div className="p-3">
          <ErrorNote error={error} title="Couldn't load what was acquired on it" />
        </div>
      ) : (
        <>
          <RegistryTable
            loading={loading && !rows}
            rows={rows}
            rowKey={(dataset) => dataset.id}
            empty="Nothing was acquired on it."
            columns={[
              {
                key: "name",
                header: "Dataset",
                cell: (dataset) => (
                  <MikroArrayDataset.Smart object={dataset}>
                    <MikroArrayDataset.DetailLink object={dataset} className="break-all font-medium hover:underline">
                      {dataset.name}
                    </MikroArrayDataset.DetailLink>
                  </MikroArrayDataset.Smart>
                ),
              },
              {
                key: "shape",
                header: "Shape",
                cell: (dataset) => (
                  <span className="font-mono text-xs text-muted-foreground">
                    {formatShape(dataset.axisNames, dataset.shape)}
                  </span>
                ),
              },
              {
                key: "acquired",
                header: "Acquired",
                className: "w-36",
                cell: (dataset) => (dataset.acquisitionStart ? <When at={dataset.acquisitionStart} time /> : <None />),
              },
              {
                key: "created",
                header: "Brought in",
                className: "w-28",
                cell: (dataset) => <When at={dataset.createdAt} />,
              },
            ]}
          />
          {rows && rows.length < total && (
            <div className="border-t border-border/50 p-2">
              <Button variant="ghost" size="sm" disabled={more} onClick={loadMore}>
                {more ? "Loading…" : `Show more (${total - rows.length} left)`}
              </Button>
            </div>
          )}
        </>
      )}
    </Panel>
  );
};
