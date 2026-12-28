import { Clock } from "lucide-react";
import { useDatasetAcquisitionQuery } from "../../api/graphql";
import { When } from "../knowledge/parts";
import type { MentionTarget } from "./mentionTargets";

/**
 * When an image was taken, as its recording says: the time its link is saved with. The
 * server reads it off the recording itself (`createInstanceMention` without a measurement),
 * so this only says so. Nothing for data that has no recording of its own.
 */
export const RecordedTime = ({ target }: { target: MentionTarget }) => {
  const { data } = useDatasetAcquisitionQuery({ variables: { id: target.id }, skip: target.kind !== "dataset" });
  if (!data) return null;
  const { acquisitionStart: start, acquisitionEnd: end } = data.arrayDataset;
  const from = start ?? end;
  return (
    <p className="flex min-w-0 flex-wrap items-center gap-x-1.5 px-2 text-xs text-muted-foreground">
      <Clock className="size-3.5 shrink-0" />
      {from ? (
        <>
          <span>Taken</span>
          <When at={from} time />
          <span>· from the recording</span>
        </>
      ) : (
        <span>The recording doesn’t say when this was taken</span>
      )}
    </p>
  );
};
