import { MikroArrayDataset } from "@/core/linkers";
import { reportErrorAs } from "@/core/notify";
import { Button } from "@/core/ui/button";
import { ErrorNote } from "@/core/ui/error-note";
import { useState } from "react";
import {
  type AcquiredDatasetFragment,
  useGetInstrumentDatasetsQuery,
  useGetPartDatasetsQuery,
  useGetSetupDatasetsQuery,
} from "../../api/graphql";
import { formatShape } from "../../specs";
import { None, Panel, When } from "../knowledge/parts";
import { RegistryTable } from "../knowledge/RegistryTable";

const PAGE = 25;
type Of = { id: string; datasetCount: number };
type Held = Of & { datasets: AcquiredDatasetFragment[] };

const firstPage = ({ id, datasetCount }: Of) => ({
  variables: { id, pagination: { limit: PAGE, offset: 0 } },
  skip: datasetCount === 0,
});
const nextPage = (held: Held | undefined) => ({ pagination: { limit: PAGE, offset: held?.datasets.length ?? 0 } });
const joined = <T extends Held>(before: T, more: T): T => ({ ...more, datasets: [...before.datasets, ...more.datasets] });

/**
 * What was acquired on an instrument, newest first. Its own query, a page at a
 * time. Renders nothing for an instrument nothing was acquired on.
 */
export const InstrumentDatasets = ({ instrument }: { instrument: Of }) => {
  const { data, error, fetchMore } = useGetInstrumentDatasetsQuery(firstPage(instrument));
  const held = data?.instrument;
  return (
    <AcquiredDatasets
      title="Acquired on it"
      of={instrument}
      held={held}
      error={error}
      loadMore={() =>
        fetchMore({
          variables: nextPage(held),
          updateQuery: (previous, { fetchMoreResult }) => ({ ...previous, instrument: joined(previous.instrument, fetchMoreResult.instrument) }),
        })
      }
    />
  );
};

/** The same of a part: acquired on any instrument that has it. */
export const PartDatasets = ({ part }: { part: Of }) => {
  const { data, error, fetchMore } = useGetPartDatasetsQuery(firstPage(part));
  const held = data?.part;
  return (
    <AcquiredDatasets
      title="Acquired with it"
      of={part}
      held={held}
      error={error}
      loadMore={() =>
        fetchMore({
          variables: nextPage(held),
          updateQuery: (previous, { fetchMoreResult }) => ({ ...previous, part: joined(previous.part, fetchMoreResult.part) }),
        })
      }
    />
  );
};

/** The same of a setup: on any of its instruments, or with a part while it was there. */
export const SetupDatasets = ({ setup }: { setup: Of }) => {
  const { data, error, fetchMore } = useGetSetupDatasetsQuery(firstPage(setup));
  const held = data?.setup;
  return (
    <AcquiredDatasets
      title="Acquired on it"
      of={setup}
      held={held}
      error={error}
      loadMore={() =>
        fetchMore({
          variables: nextPage(held),
          updateQuery: (previous, { fetchMoreResult }) => ({ ...previous, setup: joined(previous.setup, fetchMoreResult.setup) }),
        })
      }
    />
  );
};

const AcquiredDatasets = ({
  title,
  of,
  held,
  error,
  loadMore,
}: {
  title: string;
  of: Of;
  held: Held | undefined;
  error: Error | undefined;
  loadMore: () => Promise<unknown>;
}) => {
  const [more, setMore] = useState(false);
  if (of.datasetCount === 0) return null;
  const rows = held?.datasets;
  const total = held?.datasetCount ?? of.datasetCount;
  const showMore = () => {
    setMore(true);
    void loadMore()
      .catch(reportErrorAs("Couldn't load more datasets"))
      .finally(() => setMore(false));
  };

  return (
    <Panel title={title} count={total} flush>
      {error ? (
        <div className="p-3">
          <ErrorNote error={error} title="Couldn't load the datasets" />
        </div>
      ) : (
        <>
          <RegistryTable
            loading={!rows}
            rows={rows}
            rowKey={(dataset) => dataset.id}
            empty="Nothing was acquired yet."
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
              <Button variant="ghost" size="sm" disabled={more} onClick={showMore}>
                {more ? "Loading…" : `Show more (${total - rows.length} left)`}
              </Button>
            </div>
          )}
        </>
      )}
    </Panel>
  );
};
