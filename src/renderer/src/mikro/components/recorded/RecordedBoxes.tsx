import { Fragment, useMemo, useState } from "react";
import {
  MetadataAnchorBox,
  MetadataChip,
  MetadataFold,
  MetadataHeader,
  MetadataRow,
} from "@/core/data/scene/metadata/MetadataChrome";
import { cn } from "@/core/util/utils";
import type { Relation } from "@/mikro/lib/recording/reading";
import {
  answerText,
  calculatedRows,
  combinedText,
  guessText,
  knownByText,
  ranText,
  roleText,
  saysMore,
  secondsText,
  settingName,
  untilReadText,
  type Answer,
  type PartReading,
  type RecordedLike,
  type RoutineReading,
  type SettingReading,
  type Statement,
} from "@/mikro/lib/recording/recordingAt";
import { recordedParts } from "@/mikro/lib/recording/recorded";
import { useRecordingAt } from "@/mikro/lib/recording/useRecording";
import { FlameButton } from "./FlameGraph";
import { RecordedDrawings } from "./RecordedDrawing";
import { channelsIn, ofChannel, pickedOf, type Channel } from "./channels";
import { groupRecorded, shownAt, type Read, type RecordedGroup, type RecordedPosition } from "./recordedGroups";
import { TimingDiagram } from "./TimingDiagram";

/**
 * What a dataset's recording says at these positions, one channel at a time:
 * what recorded it, drawn as it was set there. Pointing at a part says how it
 * was set; the timing and all of it as text are folded away. What several
 * positions share is said once.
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

/** Nothing is said of what was held while the read ran, or nobody knows. */
const RELATION: Record<Relation, string | null> = {
  AROUND: null,
  TOGETHER: null,
  UNKNOWN: null,
  PARALLEL: "alongside",
  BEFORE: "before",
  AFTER: "after",
};

const Known = ({ answer }: { answer: Answer }) => (
  <>
    {answer.knownBy && (
      <span
        className={cn("text-foreground/40", answer.reason && "underline decoration-dotted underline-offset-2")}
        title={answer.reason ?? undefined}
      >
        {" · "}
        {knownByText(answer.knownBy)}
      </span>
    )}
  </>
);

/** How long something was held or ran, marked where that is a guess. */
const lastedText = (duration: Answer): string =>
  [`for ${answerText({ name: "duration", answer: duration })}`, guessText(duration) && knownByText(duration.knownBy!)]
    .filter(Boolean)
    .join(", ");

const Setting = ({ setting }: { setting: SettingReading }) => (
  <MetadataRow
    label={settingName(setting.name)}
    value={
      <>
        {answerText(setting)}
        <Known answer={setting.answer} />
      </>
    }
  />
);

/** What the machine says came of a part's settings, which nobody set. */
const CameTo = ({ one }: { one: Statement }) => (
  <MetadataRow
    label={one.of ? `${one.name}, ${one.of}` : one.name}
    value={
      <>
        {answerText(one)}
        <Known answer={one.answer} />
        <span className="text-foreground/40"> · stated</span>
      </>
    }
  />
);

const Part = ({ part }: { part: PartReading }) => {
  const { name, relation, role, duration, untilRead, settings, stated } = part;
  const when = [
    untilRead ? untilReadText(untilRead) : RELATION[relation],
    duration && lastedText(duration),
    role && roleText(role),
  ].filter(Boolean);
  return (
    <div className="flex flex-col gap-1">
      <MetadataHeader>
        {name}
        {when.length > 0 && (
          <span className="font-normal normal-case text-foreground/40" title={duration?.reason ?? undefined}>
            {" · "}
            {when.join(" · ")}
          </span>
        )}
      </MetadataHeader>
      {settings.map((setting) => (
        <Setting key={setting.name} setting={setting} />
      ))}
      {stated.map((one) => (
        <CameTo key={`${one.kind}|${one.name}|${one.of}`} one={one} />
      ))}
    </div>
  );
};

/** What was gone about, in its own words: how the parts were set is said with the parts. */
const Routine = ({ routine }: { routine: RoutineReading }) => {
  const { name, parts, description, duration, found } = routine;
  const when = [
    ranText(routine),
    duration && lastedText(duration),
  ].filter(Boolean);
  return (
    <div className="flex flex-col gap-1">
      <MetadataHeader>
        {name}
        {when.length > 0 && (
          <span className="font-normal normal-case text-foreground/40" title={duration?.reason ?? undefined}>
            {" · "}
            {when.join(" · ")}
          </span>
        )}
      </MetadataHeader>
      {found.flatMap((one) =>
        one.settings.map((setting) => (
          <Setting
            key={`${one.part}|${setting.name}`}
            setting={{ ...setting, name: `found ${settingName(setting.name)}, ${one.part}` }}
          />
        )),
      )}
      {parts.length > 0 && <MetadataRow label="with" value={parts.join(", ")} />}
      {description && <p className="text-foreground/60">{description}</p>}
    </div>
  );
};

const Reads = ({ read }: { read: Read }) => {
  const { recordedBy, start, after, duration, repeats, combined, calculated, needs, untimed } = read;
  return (
    <div className="flex flex-col gap-1">
      <MetadataHeader>Recorded</MetadataHeader>
      {recordedBy !== null && <MetadataRow label="by" value={recordedBy} />}
      {start ? (
        <MetadataRow label="at" value={MOMENT.format(start)} />
      ) : (
        after !== null && <MetadataRow label="after" value={secondsText(after)} />
      )}
      {duration && (
        <MetadataRow
          label="for"
          value={
            <>
              {answerText({ name: "duration", answer: duration })}
              <Known answer={duration} />
            </>
          }
        />
      )}
      {untimed && <MetadataRow label="how long" value="not in the file" />}
      {repeats > 1 && <MetadataRow label="repeated" value={`${repeats} times`} />}
      {combined.length > 0 && <MetadataRow label="reads" value={combinedText(combined)} />}
      {needs.length > 0 && <MetadataRow label="only some of" value={needs.join(", ")} />}
      {calculated.map((one, place) => (
        <Fragment key={place}>
          <MetadataHeader>Calculated from what was read</MetadataHeader>
          {calculatedRows(one).map(([label, value]) => (
            <MetadataRow key={label} label={label} value={value} />
          ))}
        </Fragment>
      ))}
    </div>
  );
};

/** Whether there is nothing to say of a part but that it was there. */
const isBare = ({ settings, stated, duration, untilRead, relation, role }: PartReading) =>
  !settings.length && !stated.length && !duration && !untilRead && !RELATION[relation] && !role;

/** All that is said in a box, in words. */
const AsText = ({ group }: { group: RecordedGroup<unknown> }) => {
  const told = group.parts.filter((part) => !isBare(part));
  const said = new Set(told.map(({ name }) => name));
  const bare = [...new Set(group.parts.filter(isBare).map(({ name }) => name))].filter((name) => !said.has(name));
  return (
    <>
      {group.reads.map((read, place) => (
        <Reads key={place} read={read} />
      ))}
      {told.map((part, place) => (
        <Part key={place} part={part} />
      ))}
      {bare.length > 0 && <MetadataRow label="also in use" value={bare.join(", ")} />}
      {group.routines.map((routine) => (
        <Routine key={routine.block} routine={routine} />
      ))}
      {group.stated.length > 0 && (
        <div className="flex flex-col gap-1">
          <MetadataHeader>Stated by the machine</MetadataHeader>
          {group.stated.map((one, place) => (
            <Setting
              key={place}
              setting={{
                ...one,
                name: [one.name, one.about, RELATION[one.relation]].filter(Boolean).join(", "),
              }}
            />
          ))}
        </div>
      )}
      {group.unused.length > 0 && <MetadataRow label="not used" value={group.unused.join(", ")} />}
    </>
  );
};

const hasText = ({ reads, parts, routines, stated, unused }: RecordedGroup<unknown>) =>
  [reads, parts, routines, stated, unused].some((said) => said.length > 0);

const ChannelPicker = ({
  channels,
  channel,
  onPick,
}: {
  channels: readonly Channel[];
  channel: number;
  onPick: (channel: number) => void;
}) => (
  <div className="flex flex-wrap gap-1" role="group" aria-label="Channel">
    {channels.map(({ index, label }) => (
      <button
        key={index}
        type="button"
        aria-pressed={index === channel}
        className={cn(
          "max-w-full truncate rounded border px-1.5 py-0.5 text-[10px] transition-colors",
          index === channel
            ? "border-primary/40 bg-primary/15 text-foreground"
            : "border-foreground/10 text-foreground/50 hover:text-foreground",
        )}
        onClick={() => onPick(index)}
      >
        {label ?? `channel ${index}`}
      </button>
    ))}
  </div>
);

export const RecordedBoxes = <R,>({
  dataset,
  positions,
  caption,
}: {
  dataset: RecordedLike;
  positions: readonly RecordedPosition<R | null>[];
  /** Who a box is about: the readings it holds at. */
  caption?: (readings: R[]) => React.ReactNode;
}) => {
  const [picked, setPicked] = useState<number | null>(null);
  const [timed, setTimed] = useState(false);
  const [worded, setWorded] = useState<boolean | null>(null);
  const channels = useMemo(() => channelsIn(positions), [positions]);
  const channel = pickedOf(channels, picked);
  const told = useMemo(() => ofChannel(positions, channel), [positions, channel]);
  const at = useMemo(() => told.map((position) => position.at), [told]);
  const answers = useRecordingAt(dataset, at);
  const names = useMemo(
    () => new Map(recordedParts(dataset.recordedWith).map(({ id, name }) => [id, name])),
    [dataset],
  );
  const groups = useMemo(() => {
    const all = groupRecorded(
      told,
      told.map((position, index) => shownAt(dataset, position.at, answers[index] ?? [])),
    );
    // A picture first; what several of them share has none of its own.
    return all.sort((a, b) => Number(b.drawings.length > 0) - Number(a.drawings.length > 0));
  }, [told, answers, dataset]);
  // Without a picture the words are all there is.
  const isWorded = worded ?? !groups.some(({ drawings }) => drawings.length > 0);

  return (
    <div className="flex min-w-0 flex-col gap-2 text-[10px]">
      {channel !== null && <ChannelPicker channels={channels} channel={channel} onPick={setPicked} />}
      {groups.map((group, index) => (
        <MetadataAnchorBox key={index} align="start">
          {caption?.(group.readings.filter((reading): reading is R => reading !== null))}
          {channel === null && group.channels.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {group.channels.map((one) => (
                <MetadataChip key={one.index}>{one.label ?? `channel ${one.index}`}</MetadataChip>
              ))}
            </div>
          )}
          <RecordedDrawings drawings={group.drawings} title={group.channels[0]?.label ?? undefined} />
          {group.timing && (
            <MetadataFold title="Timing" open={timed} onOpenChange={setTimed}>
              <TimingDiagram {...group.timing} names={names}>
                <FlameButton timing={group.timing} names={names} />
              </TimingDiagram>
            </MetadataFold>
          )}
          {hasText(group) && (
            <MetadataFold title="As text" open={isWorded} onOpenChange={setWorded}>
              <AsText group={group} />
            </MetadataFold>
          )}
        </MetadataAnchorBox>
      ))}
      {saysMore(dataset) && (
        <span className="text-foreground/60">
          There is something in this recording that this version cannot show. Update to see all of it.
        </span>
      )}
    </div>
  );
};
