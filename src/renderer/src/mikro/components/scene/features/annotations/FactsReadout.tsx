import { useMemo } from "react";
import {
  MetadataAnchorBox,
  MetadataChip,
  MetadataHeader,
  MetadataRow,
} from "@/core/data/scene/metadata/MetadataChrome";
import type { AxisCoords } from "@/mikro/lib/coords/axisPath";
import {
  answerText,
  knownByText,
  settingName,
  type Acquired,
  type FactsLike,
  type SettingReading,
} from "@/mikro/lib/facts/factsAt";
import { useFactsAt } from "@/mikro/lib/facts/useDatasetFacts";
import type { LayerState } from "../../platform/stores/sceneStore";
import { layerCoverage, pointCoverage } from "./anchorVisibility";
import { factPositions, groupFacts } from "./factPositions";

/**
 * A dataset's facts at the probed places, or at what the layer shows while
 * nothing is probed: when it was acquired there and how each part was set.
 * Worked out from facts fetched once; probing asks the server nothing.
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

export type ProbedPlace<R> = { reading: R; coords: AxisCoords };

export const FactsReadout = <R,>({
  layer,
  dataset,
  places,
  dimSelections,
  caption,
}: {
  layer: LayerState;
  dataset: FactsLike;
  /** The probed places; empty: what the layer is showing. */
  places: readonly ProbedPlace<R>[];
  /** Where the layer's sliders stand, for what it is showing. */
  dimSelections?: Readonly<Record<string, number>>;
  /** Who a box is about: the probe points it holds at. */
  caption?: (readings: R[]) => React.ReactNode;
}) => {
  const positions = useMemo(
    () =>
      places.length === 0
        ? factPositions<R | null>(layerCoverage(layer, dimSelections ?? {}), null)
        : places.flatMap(({ reading, coords }) =>
            factPositions<R | null>(pointCoverage(layer, coords), reading),
          ),
    [layer, places, dimSelections],
  );
  const at = useMemo(() => positions.map((position) => position.at), [positions]);
  const answers = useFactsAt(dataset, at);
  const groups = useMemo(() => groupFacts(positions, answers), [positions, answers]);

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
