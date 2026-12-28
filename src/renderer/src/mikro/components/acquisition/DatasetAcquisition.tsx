import { ErrorNote } from "@/core/ui/error-note";
import { useGetArrayDatasetChannelsQuery } from "@/mikro/api/graphql";
import type { RecordedLike } from "@/mikro/lib/recording/recordingAt";
import { useDatasetRecordingState, useTableRecording } from "@/mikro/lib/recording/useRecording";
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

/**
 * How all of a dataset was acquired, for where there is no scene to look into
 * (with one, the Inspect tab says it per layer). Nothing where nobody recorded it.
 */
export const WholeAcquisition = ({ dataset }: { dataset: { id: string } }) => {
  const { recorded, error: failed } = useDatasetRecordingState(dataset.id);
  const { data, error = failed } = useGetArrayDatasetChannelsQuery({ variables: { id: dataset.id }, skip: !recorded });
  if (error) return <ErrorNote error={error} title="Couldn't load how this was acquired" />;
  if (!recorded || !data) return null;
  return (
    <div className="flex min-w-0 flex-col gap-4 p-4 pt-0">
      <div className="text-xs font-semibold">Acquisition</div>
      <WholeRecording dataset={recorded} anchors={data.arrayDataset.anchors} />
    </div>
  );
};
