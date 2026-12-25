import { ErrorNote } from "@/core/ui/error-note";
import { useGetArrayDatasetChannelsQuery } from "@/mikro/api/graphql";
import type { RecordedLike } from "@/mikro/lib/recording/recordingAt";
import { useDatasetRecording, useTableRecording } from "@/mikro/lib/recording/useRecording";
import { useMemo } from "react";
import { RecordedBoxes } from "../recorded/RecordedBoxes";
import { WholePlan } from "../recorded/RecordingPlan";
import { channelNames, wholePositions } from "../recorded/recordedGroups";

type NamingAnchors = Parameters<typeof channelNames>[0];

/** How all of a dataset was recorded, a channel at a time where channels differ. `anchors` name its channels. */
const WholeRecording = ({ dataset, anchors }: { dataset: RecordedLike; anchors: NamingAnchors }) => {
  const positions = useMemo(() => wholePositions(dataset, channelNames(anchors)), [dataset, anchors]);
  return (
    <>
      {dataset.recording && dataset.recording.blocks.length > 0 && <WholePlan dataset={dataset} />}
      <RecordedBoxes dataset={dataset} positions={positions} />
    </>
  );
};

/** How a table was recorded, a row per event: an event camera's, a photon counter's. */
export const TableAcquisition = ({ table }: { table: { id: string } }) => {
  const { recorded, loading, error } = useTableRecording(table.id);
  if (error) return <ErrorNote error={error} title="Couldn't load how this was acquired" />;
  if (recorded) return <WholeRecording dataset={recorded} anchors={[]} />;
  return (
    <p className="text-xs text-muted-foreground">
      {loading ? "Loading…" : "Nobody said how this table was recorded. One computed from other data says so in its lineage."}
    </p>
  );
};

/** How a dataset was acquired: what its recording says. Its own round trip, made when the tab is opened. */
export const DatasetAcquisition = ({ dataset }: { dataset: { id: string } }) => {
  const { data, error, loading } = useGetArrayDatasetChannelsQuery({ variables: { id: dataset.id } });
  const recorded = useDatasetRecording(dataset.id);

  if (error) return <ErrorNote error={error} title="Couldn't load how this was acquired" />;
  if (!data) return loading ? <div className="text-xs text-muted-foreground">Loading…</div> : null;
  if (recorded) return <WholeRecording dataset={recorded} anchors={data.arrayDataset.anchors} />;
  return <p className="text-xs text-muted-foreground">This dataset has no recording of how it was made.</p>;
};
