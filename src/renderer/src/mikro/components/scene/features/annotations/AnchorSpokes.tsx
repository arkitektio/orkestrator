import type { ReactNode } from "react";
import { formatDisplay } from "@/core/util/quantities";
import {
  DeviceRows,
  MetadataAnchorBox,
  MetadataChip,
  MetadataFold,
  MetadataHeader,
  MetadataRow,
  ValueHistogramSpoke,
} from "@/core/data/scene/metadata/MetadataChrome";
import type {
  FullCoordinateAnchorFragment,
  MicroscopePathFragment,
} from "@/mikro/api/graphql";
import { GraphLightPathSpoke } from "@/mikro/components/lightpath/LightPathSpoke";
import { instrumentTitle } from "@/mikro/components/instrument/instrumentFacts";
import { MikroInstrument } from "@/core/linkers";
import { CtSpoke, MrSpoke, RigSpoke } from "@/core/data/scene/metadata/schematics/HardwareSpokes";

/**
 * How one coordinate anchor's metadata spokes are drawn — the presentational
 * half of the viewport's metadata overlay, split out so a surface with no
 * scene (the table dataset page, which has rows rather than a viewport) can
 * draw an anchor without dragging the scene stores in. `AnchorMetadata.tsx`
 * keeps the scene-coupled half: which anchors are in view of a layer.
 *
 * Everything here takes plain data and reads on the white-on-black chrome.
 */

/**
 * What the panel renders. Structural, so both the thin `SceneLens.activeAnchors`
 * projection and the full `FullCoordinateAnchorFragment` satisfy it — the panel
 * degrades field by field rather than switching modes.
 */
export type PanelAnchor = {
  id: string;
  coordinates: unknown;
  channelLabel?: { label: string } | null;
  /** What the numbers are, where they are no plain intensity. */
  meaning?: { quantity: string; unit?: string | null } | null;
  valueHistogram?: {
    bins: number[];
    histogram: number[];
    min?: number | null;
    max?: number | null;
    p1?: number | null;
    p99?: number | null;
  } | null;
  /** The microscope spoke, read as the light path it engaged. */
  lightPath?: MicroscopePathFragment | null;
  microscope?: FullCoordinateAnchorFragment["microscope"];
  rig?: FullCoordinateAnchorFragment["rig"];
  mr?: FullCoordinateAnchorFragment["mr"];
  ct?: FullCoordinateAnchorFragment["ct"];
  phasorCalibrations?: FullCoordinateAnchorFragment["phasorCalibrations"];
  phasorHistograms?: FullCoordinateAnchorFragment["phasorHistograms"];
  omeMetadata?: { metadata: unknown } | null;
};

/** Whether an anchor says anything besides how its data was made. */
export const saysMoreThanHow = (anchor: PanelAnchor): boolean =>
  Boolean(anchor.meaning) ||
  Boolean(anchor.valueHistogram) ||
  (anchor.phasorCalibrations?.length ?? 0) > 0 ||
  (anchor.phasorHistograms?.length ?? 0) > 0 ||
  omeEntries(anchor.omeMetadata?.metadata).length > 0;

/** An anchor without how its data was made: its recording says that, in fewer words. */
export const withoutHow = (anchor: PanelAnchor): PanelAnchor => ({
  ...anchor,
  lightPath: null,
  microscope: null,
  rig: null,
  mr: null,
  ct: null,
});

export const MicroscopeSpoke = ({
  microscope,
  drawn = false,
}: {
  microscope: NonNullable<FullCoordinateAnchorFragment["microscope"]>;
  /** Its light path is drawn, which says most of it already. */
  drawn?: boolean;
}) => {
  const { stage, focus, temperature, humidity, co2, devices } = microscope.state;
  const stagePose = stage
    ? [stage.x, stage.y, stage.z]
        .map((axis) => formatDisplay(axis, "length"))
        .join(" / ")
    : null;
  const percent = (value: number) => `${Math.round(value * 100)} %`;
  // A state that only names its instrument is drawn as the light path, not here.
  if (!stagePose && focus == null && temperature == null && humidity == null && co2 == null && devices.length === 0) {
    return null;
  }
  const rows = <DeviceRows devices={devices} />;

  return (
    <div className="flex flex-col gap-1">
      <MetadataHeader>Microscope</MetadataHeader>
      {stagePose && <MetadataRow label="stage" value={stagePose} />}
      {focus != null && <MetadataRow label="focus" value={formatDisplay(focus, "length")} />}
      {temperature != null && (
        <MetadataRow label="temp" value={formatDisplay(temperature)} />
      )}
      {humidity != null && <MetadataRow label="humidity" value={percent(humidity)} />}
      {co2 != null && <MetadataRow label="CO₂" value={percent(co2)} />}
      {drawn && devices.length > 0 ? <MetadataFold title="What the file says">{rows}</MetadataFold> : rows}
    </div>
  );
};

export const PhasorSpoke = ({ anchor }: { anchor: PanelAnchor }) => {
  const calibrations = anchor.phasorCalibrations ?? [];
  const histograms = anchor.phasorHistograms ?? [];
  if (calibrations.length === 0 && histograms.length === 0) return null;

  return (
    <div className="flex flex-col gap-1">
      <MetadataHeader>Phasor</MetadataHeader>
      {calibrations.map((calibration) => (
        <MetadataRow
          key={calibration.id}
          label={`h${calibration.harmonic} cal`}
          value={[
            calibration.phaseOffset != null &&
              `φ ${calibration.phaseOffset.toFixed(3)}`,
            calibration.modulationFactor != null &&
              `m ${calibration.modulationFactor.toFixed(3)}`,
            calibration.reference,
          ]
            .filter(Boolean)
            .join(" · ")}
        />
      ))}
      {histograms.map((histogram) => (
        <MetadataRow
          key={histogram.id}
          label={`h${histogram.harmonic} dist`}
          value={`${histogram.axis} · ${histogram.bins}² bins · ${
            histogram.calibrated ? "calibrated" : "uncalibrated"
          }${histogram.total != null ? ` · n=${histogram.total}` : ""}`}
        />
      ))}
    </div>
  );
};

/** "velocity, in cm/s" */
export const meaningText = ({ quantity, unit }: NonNullable<PanelAnchor["meaning"]>): string =>
  [quantity.toLowerCase().replaceAll("_", " "), unit && `in ${unit}`].filter(Boolean).join(", ");

/** OME metadata is a whole document; a panel shows its headline entries. */
const OME_ENTRY_LIMIT = 8;

/**
 * The top-level SCALAR entries of an OME metadata document, capped. Nested
 * objects and arrays (planes, channels, the instrument tree) are skipped
 * rather than stringified: a JSON blob in a 9px row tells nobody anything.
 */
export const omeEntries = (metadata: unknown): [string, string][] => {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
    return [];
  }
  return Object.entries(metadata as Record<string, unknown>)
    .filter(([, value]) => value !== null && value !== undefined && typeof value !== "object")
    .slice(0, OME_ENTRY_LIMIT)
    .map(([key, value]) => [key, String(value)]);
};

export const OmeSpoke = ({ omeMetadata }: { omeMetadata: { metadata: unknown } }) => {
  const entries = omeEntries(omeMetadata.metadata);
  if (entries.length === 0) return null;

  return (
    <div className="flex flex-col gap-1">
      <MetadataHeader>OME</MetadataHeader>
      {entries.map(([key, value]) => (
        <MetadataRow key={key} label={key} value={value} />
      ))}
    </div>
  );
};

/** One in-view anchor: whichever metadata spokes it carries. */
export const ActiveAnchor = ({
  anchor,
  align,
  children,
}: {
  anchor: PanelAnchor;
  /** Which edge the box hangs off; the box's own default when omitted. */
  align?: "start" | "end";
  /** A caption the host puts first in the box (who this anchor applies to). */
  children?: ReactNode;
}) => {
  const hasSpokes =
    Boolean(anchor.channelLabel) ||
    Boolean(anchor.meaning) ||
    Boolean(anchor.valueHistogram) ||
    Boolean(anchor.lightPath?.path) ||
    Boolean(anchor.microscope) ||
    Boolean(anchor.rig) ||
    Boolean(anchor.mr) ||
    Boolean(anchor.ct) ||
    (anchor.phasorCalibrations?.length ?? 0) > 0 ||
    (anchor.phasorHistograms?.length ?? 0) > 0 ||
    omeEntries(anchor.omeMetadata?.metadata).length > 0;

  return (
    <MetadataAnchorBox align={align}>
      {children}
      {/* Which slice the anchor pins is not shown — the host decided it is in
          view, and that is all the reader needs; the coordinates are noise
          on a viewport. A host where they are the identity (a table, whose
          rows have no slider) captions the box itself. */}
      {anchor.channelLabel?.label && (
        <MetadataChip>{anchor.channelLabel.label}</MetadataChip>
      )}

      {anchor.meaning && <MetadataRow label="values" value={meaningText(anchor.meaning)} />}

      {anchor.valueHistogram && (
        <ValueHistogramSpoke histogram={anchor.valueHistogram} />
      )}

      {anchor.lightPath?.path && (
        // Full width: a drawing has no content to size itself by.
        <div className="flex w-full flex-col gap-1">
          <div className="flex items-baseline justify-between gap-2">
            <MetadataHeader>Light path</MetadataHeader>
            {anchor.lightPath.instrument && (
              <MikroInstrument.DetailLink
                object={anchor.lightPath.instrument}
                className="min-w-0 truncate text-[9px] text-foreground/40 hover:text-foreground hover:underline"
              >
                {instrumentTitle(anchor.lightPath.instrument)}
              </MikroInstrument.DetailLink>
            )}
          </div>
          <GraphLightPathSpoke
            graph={anchor.lightPath.path}
            state={anchor.lightPath.state}
            assets={anchor.lightPath.instrument?.assets}
            title={anchor.channelLabel?.label}
            instrument={anchor.lightPath.instrument}
          />
        </div>
      )}

      {anchor.microscope && <MicroscopeSpoke microscope={anchor.microscope} drawn={Boolean(anchor.lightPath?.path)} />}

      {anchor.rig && <RigSpoke state={anchor.rig.state} />}

      {anchor.mr && <MrSpoke state={anchor.mr.state} />}

      {anchor.ct && <CtSpoke state={anchor.ct.state} />}

      {anchor.omeMetadata && <OmeSpoke omeMetadata={anchor.omeMetadata} />}

      <PhasorSpoke anchor={anchor} />

      {!hasSpokes && (
        <span className="text-[9px] text-foreground/40">no metadata recorded</span>
      )}
    </MetadataAnchorBox>
  );
};
