import { CalendarClock, Clock } from "lucide-react";
import { useDatasetAcquisitionQuery, useGetInstanceMentionsQuery } from "../../api/graphql";
import { When } from "../knowledge/parts";
import { Quick, TimeChip } from "../protocol/EventTimeLine";
import { after, endsEarly, type EventTime, LENGTHS, thisMinute, timeLabel, withStart } from "../protocol/eventTime";
import { instanceFilterOf, type MentionTarget } from "./mentionTargets";

/**
 * When an image was taken: the time its link is saved with. The recording says it, or the
 * measurement the image is in already; where neither does, whoever links it can (`taken`),
 * and need not. Nothing for data that has no recording of its own.
 */
export const RecordedTime = ({ target, taken, onTaken }: { target: MentionTarget; taken: EventTime; onTaken: (taken: EventTime) => void }) => {
  const skip = target.kind !== "dataset";
  const { data } = useDatasetAcquisitionQuery({ variables: { id: target.id }, skip });
  const mentions = useGetInstanceMentionsQuery({ variables: { filters: instanceFilterOf(target), pagination: { limit: 100 } }, skip });
  if (!data || !mentions.data) return null;
  const { acquisitionStart, acquisitionEnd } = data.arrayDataset;
  const recorded = acquisitionStart ?? acquisitionEnd;
  // Its time is that measurement's: mikro takes no other here.
  const measurement = mentions.data.instanceMentions.find((mention) => mention.measurement)?.measurement;
  const from = recorded ?? measurement?.start;
  const { start, end } = taken;
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 px-2 text-xs text-muted-foreground">
      <Clock className="size-3.5 shrink-0" />
      {from ? (
        <>
          <span>Taken</span>
          <When at={from} time />
          <span>{recorded ? "· from the recording" : "· from its measurement"}</span>
        </>
      ) : measurement ? (
        <span>The recording doesn’t say when this was taken</span>
      ) : (
        <span title="The recording doesn’t say when">
          Taken
          <TimeChip
            name="Taken"
            icon={CalendarClock}
            value={start}
            label={start ? timeLabel(start) : "unknown day"}
            onChange={(next) => onTaken(next ? withStart(taken, next) : {})}
            clear="Unknown"
            quick={(set) => <Quick onClick={() => set(thisMinute())}>Now</Quick>}
          />
          {start && (
            <>
              until
              <TimeChip
                name="Until"
                icon={Clock}
                value={end}
                near={start}
                wrong={endsEarly(taken)}
                label={end ? timeLabel(end, start) : "no end"}
                onChange={(next) => onTaken({ start, end: next })}
                clear="No end"
                quick={(set) =>
                  LENGTHS.map(({ label, minutes }) => (
                    <Quick key={label} onClick={() => set(after(start, minutes))}>
                      {label}
                    </Quick>
                  ))
                }
              />
            </>
          )}
        </span>
      )}
    </div>
  );
};
