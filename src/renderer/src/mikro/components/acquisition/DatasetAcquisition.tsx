import { MikroInstrument } from "@/core/linkers";
import { ErrorNote } from "@/core/ui/error-note";
import { formatDisplay } from "@/core/util/quantities";
import { useGetArrayDatasetAcquisitionQuery, type AcquisitionAnchorFragment } from "@/mikro/api/graphql";
import type { RecordedLike } from "@/mikro/lib/recording/recordingAt";
import { useDatasetRecording, useTableRecording } from "@/mikro/lib/recording/useRecording";
import { useMemo } from "react";
import { RecordedBoxes } from "../recorded/RecordedBoxes";
import { WholePlan } from "../recorded/RecordingPlan";
import { channelNames, wholePositions } from "../recorded/recordedGroups";
import { instrumentTitle } from "../instrument/instrumentFacts";
import { GraphLightPathSpoke } from "../lightpath/LightPathSpoke";
import { MetadataDocument } from "./MetadataDocument";
import { anchorWhere } from "./metadataRows";

/** The page of anchors the query asks for (`GetArrayDatasetAcquisition`). */
const ANCHOR_PAGE = 200;

const Fact = ({ label, value }: { label: string; value: string }) => (
  <div className="flex items-baseline gap-2">
    <span className="text-xs text-muted-foreground">{label}</span>
    <span className="min-w-0 break-words font-mono text-xs">{value}</span>
  </div>
);

const moment = (at: string) =>
  new Date(at).toLocaleString([], { dateStyle: "medium", timeStyle: "medium" });

/** What the microscope state says besides its light path, as label and value. Only what was recorded. */
const microscopeFacts = (microscope: AcquisitionAnchorFragment["microscope"]): [string, string][] => {
  if (!microscope) return [];
  const { stage, focus, temperature, humidity, co2 } = microscope.state;
  const percent = (value: number) => `${Math.round(value * 100)} %`;
  const facts: [string, string | null][] = [
    ["Stage", stage ? [stage.x, stage.y, stage.z].map((axis) => formatDisplay(axis, "length")).join(" / ") : null],
    ["Focus", focus != null ? formatDisplay(focus, "length") : null],
    ["Temperature", temperature != null ? formatDisplay(temperature) : null],
    ["Humidity", humidity != null ? percent(humidity) : null],
    ["CO₂", co2 != null ? percent(co2) : null],
  ];
  return facts.filter((fact): fact is [string, string] => fact[1] !== null);
};

/** `recorded`: how it was made is the recording's to say, and is not said again here. */
const AnchorAcquisition = ({ anchor, recorded }: { anchor: AcquisitionAnchorFragment; recorded: boolean }) => {
  const where = anchorWhere(anchor.coordinates);
  const window = anchor.acquisitionWindow;
  const facts = recorded ? [] : microscopeFacts(anchor.microscope);
  const lightPath = recorded ? null : anchor.lightPath;
  const instrument = lightPath?.instrument;
  if (recorded && !window && !anchor.omeMetadata && !anchor.acquisitionMetadata) return null;

  return (
    <section className="flex min-w-0 flex-col gap-3 border-t border-border/50 pt-3 first:border-t-0 first:pt-0">
      <div className="flex min-w-0 items-baseline gap-2">
        <h3 className="min-w-0 truncate text-sm font-semibold">
          {anchor.channelLabel?.label ?? where ?? "Whole dataset"}
        </h3>
        {anchor.channelLabel?.label && where && (
          <span className="shrink-0 font-mono text-[0.625rem] text-muted-foreground">{where}</span>
        )}
      </div>

      {(window || facts.length > 0) && (
        <div className="flex flex-col gap-1">
          {window &&
            (window.start === window.end ? (
              <Fact label="Acquired" value={moment(window.start)} />
            ) : (
              <>
                <Fact label="From" value={moment(window.start)} />
                <Fact label="To" value={moment(window.end)} />
              </>
            ))}
          {facts.map(([label, value]) => (
            <Fact key={label} label={label} value={value} />
          ))}
        </div>
      )}

      {lightPath?.path && (
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex items-baseline gap-2">
            <div className="text-xs font-semibold">Light path</div>
            {instrument && (
              <MikroInstrument.DetailLink
                object={instrument}
                className="ml-auto min-w-0 truncate text-[0.625rem] text-muted-foreground hover:text-foreground hover:underline"
              >
                {instrumentTitle(instrument)}
              </MikroInstrument.DetailLink>
            )}
          </div>
          <GraphLightPathSpoke
            graph={lightPath.path}
            state={lightPath.state}
            assets={instrument?.assets}
            title={anchor.channelLabel?.label}
            instrument={instrument}
          />
        </div>
      )}

      {anchor.omeMetadata && <MetadataDocument title="OME metadata" metadata={anchor.omeMetadata.metadata} />}
      {anchor.acquisitionMetadata && (
        <MetadataDocument title="Source header" metadata={anchor.acquisitionMetadata.metadata} />
      )}
    </section>
  );
};

/** How all of a dataset was recorded, a channel at a time where channels differ. */
const WholeRecording = ({
  dataset,
  anchors,
}: {
  dataset: RecordedLike;
  anchors: readonly AcquisitionAnchorFragment[];
}) => {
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
 * How a dataset was acquired: what its recording says, then what its anchors
 * recorded where it was made before there were recordings -- when, on which light
 * path of which instrument, how the microscope stood -- and the two documents
 * ingest kept whole. Its own round trip, made when the tab is opened.
 */
export const DatasetAcquisition = ({ dataset }: { dataset: { id: string } }) => {
  const { data, error, loading } = useGetArrayDatasetAcquisitionQuery({ variables: { id: dataset.id } });

  const recorded = useDatasetRecording(dataset.id);

  if (error) return <ErrorNote error={error} title="Couldn't load how this was acquired" />;
  if (!data) return loading ? <div className="text-xs text-muted-foreground">Loading…</div> : null;

  // Only the anchors that say how the data was acquired: the query asks for them by spoke.
  const anchors = data.arrayDataset.anchors;

  return (
    <>
      {recorded && <WholeRecording dataset={recorded} anchors={anchors} />}
      {anchors.length === 0 && !recorded && (
        <p className="text-xs text-muted-foreground">
          Nothing was recorded about how this dataset was acquired.
        </p>
      )}
      {anchors.map((anchor) => (
        <AnchorAcquisition key={anchor.id} anchor={anchor} recorded={Boolean(recorded)} />
      ))}
      {anchors.length >= ANCHOR_PAGE && (
        <p className="text-xs text-muted-foreground">
          The first {ANCHOR_PAGE} are shown; this dataset has more.
        </p>
      )}
    </>
  );
};
