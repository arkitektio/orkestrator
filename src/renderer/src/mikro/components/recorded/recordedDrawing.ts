import type { CtStateLike } from "@/core/data/scene/metadata/schematics/ctScene";
import type { EmPartLike, EmStateLike } from "@/core/data/scene/metadata/schematics/emScene";
import type { MrStateLike, MrStepLike } from "@/core/data/scene/metadata/schematics/mrScene";
import { fieldRows, type InspectSection } from "@/core/data/scene/metadata/schematics/SchematicInspector";
import { plain, shown } from "@/core/data/scene/metadata/schematics/quantity";
import { shortNumber, unitSymbol } from "@/mikro/lib/facts/factUnits";
import { answerText, textOf, type Answer, type PositionReading } from "@/mikro/lib/facts/factsAt";
import type { RecordingLike } from "@/mikro/lib/facts/recorded";
import type { DrawnPath } from "../lightpath/lightPathModel";
import { recordedPathAt, settingDetails, settingRows } from "./recordedPath";

/**
 * What a dataset was recorded with, as it was set at one position, ready to be
 * drawn: a light path, an MR scanner and its sequence, an electron microscope
 * or a CT scanner. All of it is worked out from the facts; none of it is stored.
 */
export type Drawing =
  | { kind: "light"; path: DrawnPath }
  | { kind: "mr"; state: MrStateLike; parts: InspectSection[] }
  | { kind: "em"; state: EmStateLike }
  | { kind: "ct"; state: CtStateLike; parts: InspectSection[] };

/** One part's settings as the drawings take them. Null: not said, or not known there. */
const reader = (reading: PositionReading, part: string | undefined) => {
  const settings = part === undefined ? undefined : reading.said.get(part);
  const scalar = (name: string) => settings?.get(name)?.scalar ?? null;
  return {
    settings,
    /** A quantity, by its symbol: "2.98 ms". */
    text: (name: string): string | null => {
      const said = scalar(name);
      if (!said) return null;
      return "number" in said && said.unit === null
        ? shortNumber(said.number)
        : answerText({ name: "", answer: settings?.get(name) as Answer });
    },
    number: (name: string): number | null => {
      const said = scalar(name);
      return said && "number" in said ? said.number : null;
    },
    /** A time before zero, as how long before. */
    before: (name: string): string | null => {
      const said = scalar(name);
      if (!said || !("number" in said) || said.unit === null || said.number > 0) return null;
      return `${shortNumber(-said.number)} ${unitSymbol(said.unit)}`;
    },
    isOff: (name: string): boolean => {
      const said = scalar(name);
      return said !== null && "flag" in said && !said.flag;
    },
  };
};

const words = (kind: string): string => kind.toLowerCase().replaceAll("_", " ");

type Component = { id: string; kind: string; label?: string | null };

/** What a part is, then how it was set. */
const section = (part: Component, reading: PositionReading, lights?: string): InspectSection => ({
  id: `part-${part.id}`,
  part: lights,
  title: part.label || part.id,
  kind: words(part.kind),
  rows: [
    ...fieldRows(part, ["id", "kind", "label"]).filter((row) => row.value !== null),
    ...settingRows(reading.said.get(part.id)),
  ],
});

type Mr = NonNullable<RecordingLike["mr"]>;

const mrAt = ({ hardware, sequence }: Mr, reading: PositionReading): Drawing => {
  const components = hardware?.components ?? [];
  const magnet = components.find((one) => one.__typename === "MrMagnet");
  const whole = reader(reading, sequence?.id);
  const played = sequence?.steps ?? [];
  const first = (kind: string) => reader(reading, played.find((step) => step.kind === kind)?.id);
  const inversion = played.find((step) => step.preparation === "INVERSION");
  const diffusion = first("DIFFUSE");
  const direction = ["x", "y", "z"].map((axis) => diffusion.number(`direction_${axis}`));
  const bValue = diffusion.text("b_value");

  const state: MrStateLike = {
    fieldStrength: magnet && "fieldStrength" in magnet ? magnet.fieldStrength : null,
    imagingFrequency: whole.text("imaging_frequency"),
    sequence: sequence?.families,
    sequenceName: sequence?.name,
    acquisition: sequence?.acquisition,
    repetitionTime: whole.text("repetition_time"),
    echoTime: first("READ").text("at"),
    inversionTime: reader(reading, inversion?.id).before("at"),
    flipAngle: first("EXCITE").text("flip_angle"),
    phaseEncoding: sequence?.phaseEncoding,
    sliceEncoding: sequence?.sliceEncoding,
    totalReadoutTime: first("READ").text("duration"),
    inPlaneAcceleration: whole.number("in_plane_acceleration"),
    multibandFactor: whole.number("multiband_factor"),
    diffusion:
      bValue === null
        ? null
        : { bValue, direction: direction.filter((share): share is number => share !== null) },
    steps: played.map((step): MrStepLike => {
      const said = reader(reading, step.id);
      return {
        id: step.id,
        kind: step.kind,
        inferred: step.inferred,
        preparation: step.preparation,
        at: said.text("at"),
        flipAngle: said.text("flip_angle"),
        bValue: said.text("b_value"),
        echoTrainLength: said.number("echo_train_length"),
        spoiling: step.spoiling,
      };
    }),
  };
  return {
    kind: "mr",
    state,
    parts: [
      ...played.map((step) => section(step, reading)),
      ...components.map((one) => section(one, reading, one === magnet ? "magnet" : undefined)),
    ],
  };
};

type Ct = NonNullable<RecordingLike["ct"]>;

const ctAt = ({ acquisition, contrastAgent, hardware, reconstruction }: Ct, reading: PositionReading): Drawing => {
  const { components } = hardware;
  const of = (kind: string) => reader(reading, components.find((one) => one.kind === kind)?.id);
  const [scanner, tube, gantry, table] = ["SCANNER", "TUBE", "GANTRY", "TABLE"].map(of);
  const image = reader(reading, reconstruction?.id);
  const filters = components.flatMap((one) =>
    one.__typename === "CtFilter" && !reader(reading, one.id).isOff("in_beam")
      ? [[one.material || one.label || one.id, shown(one.thickness)].filter(Boolean).join(" ")]
      : [],
  );
  const lit: Record<string, string> = { TUBE: "tube", FILTER: "tube", GANTRY: "gantry", DETECTOR: "detector" };
  return {
    kind: "ct",
    state: {
      tubeVoltage: tube.text("voltage"),
      tubeCurrent: tube.text("current"),
      exposureTime: tube.text("exposure"),
      exposure: tube.text("charge"),
      focalSpot: tube.text("focal_spot"),
      filtration: filters.join(", ") || null,
      acquisition,
      pitch: table.number("pitch"),
      gantryTilt: gantry.text("tilt"),
      gantryAngle: gantry.text("angle"),
      sourceToDetector: gantry.text("source_to_detector"),
      sourceToIsocenter: gantry.text("source_to_isocenter"),
      sliceThickness: image.text("slice_thickness"),
      convolutionKernel: textOf(image.settings?.get("kernel")),
      projections: image.number("projections"),
      doseIndex: scanner.text("dose_index"),
      contrastAgent,
    },
    parts: [
      ...components.map((one) => section(one, reading, lit[one.kind])),
      ...(reconstruction ? [section({ ...reconstruction, kind: "RECONSTRUCTION", label: "Reconstruction" }, reading)] : []),
    ],
  };
};

type Em = NonNullable<RecordingLike["em"]>;

/** Heard around the beam, not in it. */
const AROUND: ReadonlySet<string> = new Set(["DARK_FIELD", "HIGH_ANGLE_DARK_FIELD"]);
const SIGNAL: Record<string, string> = {
  BRIGHT_FIELD: "BF",
  DARK_FIELD: "DF",
  HIGH_ANGLE_DARK_FIELD: "HAADF",
  SECONDARY: "SE",
  BACKSCATTERED: "BSE",
  ENERGY_LOSS: "EELS",
  XRAY: "X-ray",
};

const joined = (...said: (string | null | undefined)[]): string | null =>
  said.filter(Boolean).join(" · ") || null;

const emAt = ({ mode, hardware, specimen }: Em, reading: PositionReading): Drawing => {
  const parts = hardware.components.map((one): EmPartLike => {
    const said = reader(reading, one.id);
    const signal = textOf(said.settings?.get("signal"));
    const magnification = said.number("magnification");
    const captions: Record<string, string | null> = {
      SOURCE: joined(said.text("voltage"), said.text("current")),
      LENS: joined(
        said.text("defocus") && `Δf ${said.text("defocus")}`,
        said.text("working_distance") && `WD ${said.text("working_distance")}`,
        magnification === null ? null : `${plain(magnification)}×`,
      ),
      ENERGY_FILTER: said.text("energy_width"),
      DETECTOR: joined(signal && (SIGNAL[signal] ?? words(signal)), said.text("exposure") ?? said.text("dwell_time")),
      STAGE: joined(said.text("tilt") && `tilt ${said.text("tilt")}`, said.text("bias")),
      ION_COLUMN: joined("species" in one ? one.species : null, said.text("voltage")),
    };
    const unheard = one.kind === "DETECTOR" && reading.recordedBy !== null && reading.recordedBy !== one.id;
    const rows = section(one, reading).rows;
    return {
      id: one.id,
      name: one.label || one.id,
      kind: one.kind,
      role: "role" in one ? one.role : null,
      used: !said.isOff("in_beam") && !unheard,
      caption: captions[one.kind] ?? null,
      tilt: said.text("tilt"),
      annular: signal !== null && AROUND.has(signal),
      details: rows.flatMap(({ label, value }) => (value === null ? [] : [{ label, value }])),
      rows,
    };
  });
  const held = reader(reading, specimen?.id);
  return {
    kind: "em",
    state: {
      mode,
      parts,
      specimen: specimen && {
        id: specimen.id,
        name: specimen.label || "Specimen",
        caption: joined(held.text("dose"), held.text("section_thickness")),
        details: [
          ...(specimen.sectioning ? [{ label: "sectioning", value: words(specimen.sectioning) }] : []),
          ...settingDetails(held.settings),
        ],
        rows: [
          { label: "sectioning", value: specimen.sectioning ? words(specimen.sectioning) : null },
          ...settingRows(held.settings),
        ],
      },
    },
  };
};

/** Null: nobody said what it was recorded with, or none of it was used there. */
export const drawingAt = (
  recording: RecordingLike | null | undefined,
  reading: PositionReading,
): Drawing | null => {
  if (recording?.lightPath) {
    const path = recordedPathAt(recording.lightPath, reading);
    return path && { kind: "light", path };
  }
  if (recording?.mr) return mrAt(recording.mr, reading);
  if (recording?.em) return emAt(recording.em, reading);
  if (recording?.ct) return ctAt(recording.ct, reading);
  return null;
};

/** The same for two positions exactly when they are drawn, and described, the same. */
export const drawingKey = (drawing: Drawing): string =>
  JSON.stringify(drawing, (key, value: unknown) => (key === "raw" ? undefined : value));
