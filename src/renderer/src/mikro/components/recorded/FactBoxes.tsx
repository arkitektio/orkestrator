import { useMemo } from "react";
import {
  MetadataAnchorBox,
  MetadataChip,
  MetadataHeader,
  MetadataRow,
} from "@/core/data/scene/metadata/MetadataChrome";
import {
  answerText,
  knownByText,
  settingName,
  type Acquired,
  type FactsLike,
  type SettingReading,
} from "@/mikro/lib/facts/factsAt";
import { useFactsAt } from "@/mikro/lib/facts/useDatasetFacts";
import { groupFacts, type FactPosition } from "./factGroups";
import { RecordedDrawing } from "./RecordedDrawing";
import { drawingAt } from "./recordedDrawing";

/**
 * What a dataset's facts say at these positions, as boxes: what recorded it,
 * drawn as it was set there, when it was acquired and how each part was set.
 * What several positions share is said once.
 */

/** With milliseconds: consecutive frames are often less than a second apart. */
const MOMENT = new Intl.DateTimeFormat([], {
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  fractionalSecondDigits: 3,
});

const acquiredText = ({ start, delay }: Acquired): string => {
  if (start) return MOMENT.format(start);
  return delay ? answerText({ name: "delay", answer: delay }) : "not known";
};

const Setting = ({ setting }: { setting: SettingReading }) => (
  <MetadataRow
    label={settingName(setting.name)}
    value={
      <>
        {answerText(setting)}
        {setting.answer.knownBy && (
          <span className="text-foreground/40"> · {knownByText(setting.answer.knownBy)}</span>
        )}
      </>
    }
  />
);

export const FactBoxes = <R,>({
  dataset,
  positions,
  caption,
}: {
  dataset: FactsLike;
  positions: readonly FactPosition<R | null>[];
  /** Who a box is about: the readings it holds at. */
  caption?: (readings: R[]) => React.ReactNode;
}) => {
  const at = useMemo(() => positions.map((position) => position.at), [positions]);
  const answers = useFactsAt(dataset, at);
  const groups = useMemo(() => {
    const drawings = answers.map((answer) => drawingAt(dataset.recording, answer));
    return groupFacts(positions, answers, drawings);
  }, [positions, answers, dataset]);

  return (
    <div className="flex min-w-0 flex-col gap-2 text-[10px]">
      {groups.map((group, index) => (
        <MetadataAnchorBox key={index} align="start">
          {caption?.(group.readings.filter((reading): reading is R => reading !== null))}
          {(group.channels.length > 0 || group.label) && (
            <div className="flex flex-wrap gap-1">
              {group.channels.length > 0 ? (
                group.channels.map((channel) => (
                  <MetadataChip key={channel.index}>
                    {channel.label ?? `channel ${channel.index}`}
                  </MetadataChip>
                ))
              ) : (
                <MetadataChip>{group.label}</MetadataChip>
              )}
            </div>
          )}
          {group.drawing && (
            <RecordedDrawing drawing={group.drawing} title={group.label ?? undefined} />
          )}
          {group.acquired && (
            <div className="flex flex-col gap-1">
              <MetadataHeader>Acquired</MetadataHeader>
              <MetadataRow label="at" value={acquiredText(group.acquired)} />
              {group.acquired.lasting && (
                <MetadataRow
                  label="for"
                  value={answerText({ name: "lasting", answer: group.acquired.lasting })}
                />
              )}
            </div>
          )}
          {group.parts.map((part) => (
            <div key={part.id} className="flex flex-col gap-1">
              <MetadataHeader>{part.name}</MetadataHeader>
              {part.settings.map((setting) => (
                <Setting key={setting.name} setting={setting} />
              ))}
            </div>
          ))}
          {group.unused.length > 0 && (
            <MetadataRow label="not used" value={group.unused.join(", ")} />
          )}
        </MetadataAnchorBox>
      ))}
    </div>
  );
};
