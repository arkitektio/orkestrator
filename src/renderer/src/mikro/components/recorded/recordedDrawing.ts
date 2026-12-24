import type { CtStateLike } from "@/core/data/scene/metadata/schematics/ctScene";
import type { EmPartLike, EmStateLike } from "@/core/data/scene/metadata/schematics/emScene";
import type { MrStateLike, MrStepLike } from "@/core/data/scene/metadata/schematics/mrScene";
import type { RigStateLike } from "@/core/data/scene/metadata/schematics/rigScene";
import { fieldRows, type InspectSection } from "@/core/data/scene/metadata/schematics/SchematicInspector";
import { plain, shown } from "@/core/data/scene/metadata/schematics/quantity";
import type { ClaimKind } from "@/mikro/api/graphql";
import type { AxisCoords } from "@/mikro/lib/coords/axisPath";
import { began, isLoop, lasted, turnLength, up, walk, type Placed } from "@/mikro/lib/recording/blocks";
import { isInEffect } from "@/mikro/lib/recording/reading";
import type { RecordedWithLike } from "@/mikro/lib/recording/recorded";
import {
  answerText,
  type Answer,
  type PositionReading,
  type RecordedLike,
} from "@/mikro/lib/recording/recordingAt";
import { textOf } from "@/mikro/lib/recording/route";
import { shortNumber } from "@/mikro/lib/recording/units";
import type { DrawnPath } from "../lightpath/lightPathModel";
import { recordedPathAt, settingDetails, settingRows } from "./recordedPath";

/**
 * What a dataset was recorded with, as it was set at one position, ready to be
 * drawn: a light path, an MR scanner and its sequence, an electron microscope,
 * a CT scanner or a patch-clamp rig. All of it is worked out from the
 * recording; none of it is stored.
 */
export type Drawing =
  | { kind: "light"; path: DrawnPath }
  | { kind: "mr"; state: MrStateLike; parts: InspectSection[] }
  | { kind: "em"; state: EmStateLike }
  | { kind: "ct"; state: CtStateLike; parts: InspectSection[] }
  | { kind: "rig"; state: RigStateLike; parts: InspectSection[] };

const textFor = (answer: Answer | null | undefined): string | null => {
  const said = answer?.scalar;
  if (!said) return null;
  return "number" in said && said.unit === null
    ? shortNumber(said.number)
    : answerText({ name: "", answer });
};

/**
 * One part's settings as the drawings take them. Null: not said, or not known
 * there. What a machine did to it before its read counts as well: a pulse is
 * over by the time of its echo.
 */
const reader = (reading: PositionReading, part: string | undefined) => {
  const settings = part === undefined ? undefined : reading.ever.get(part);
  const scalar = (name: string) => settings?.get(name)?.scalar ?? null;
  return {
    settings,
    /** A quantity, by its symbol: "2.98 ms". */
    text: (name: string): string | null => textFor(settings?.get(name)),
    number: (name: string): number | null => {
      const said = scalar(name);
      return said && "number" in said ? said.number : null;
    },
    isOff: (name: string): boolean => {
      const said = scalar(name);
      return said !== null && "flag" in said && !said.flag;
    },
  };
};

/** What the machine stated of its own doing. */
const statedAs = (reading: PositionReading, kind: `${ClaimKind}`): string | null =>
  textFor(reading.stated.find((one) => one.kind === kind)?.answer);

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
    ...settingRows(reading.ever.get(part.id)),
  ],
});

type Mr = NonNullable<RecordedWithLike["mr"]>;

const milliseconds = (seconds: number | null): string | null =>
  seconds === null ? null : `${shortNumber(seconds * 1000)} ms`;

/**
 * When each step was played in one repetition, by its middle and in seconds
 * from the middle of the excitation; and how long a repetition took.
 */
const repetitionOf = ({ readout }: PositionReading, position: AxisCoords, excitations: ReadonlySet<string>) => {
  const middles = new Map<string, number>();
  if (!readout) return { middles, repetition: null };
  const partsOf = ({ block }: Placed) =>
    block.part != null ? [block.part] : (block.settings ?? []).map((one) => one.part);
  const around = up(readout.read);
  const excites = (one: Placed) => partsOf(one).some((part) => excitations.has(part));
  const turn =
    around.find((one) => isLoop(one) && walk(one).some(excites)) ?? around[around.length - 1];
  if (!turn) return { middles, repetition: null };
  for (const one of walk(turn)) {
    if (one === turn) continue;
    const start = began(one, position, { since: turn, centred: true });
    if (start === null) continue;
    // Of a readout with several blocks, the first.
    for (const part of partsOf(one)) {
      // What is only held around the others is no step of its own.
      if (one.inside.length > 0 || middles.has(part)) continue;
      middles.set(part, start + (lasted(one, position) ?? 0) / 2);
    }
  }
  const zero = [...excitations].flatMap((id) => middles.get(id) ?? [])[0] ?? 0;
  for (const [part, middle] of middles) middles.set(part, middle - zero);
  return { middles, repetition: turnLength(turn, position) };
};

const mrAt = ({ hardware, sequence }: Mr, reading: PositionReading, position: AxisCoords): Drawing => {
  const components = hardware?.components ?? [];
  const magnet = components.find((one) => one.__typename === "MrMagnet");
  const whole = reader(reading, sequence?.id);
  const played = sequence?.steps ?? [];
  const firstOf = (kind: string) => played.find((step) => step.kind === kind)?.id;
  const inversion = played.find((step) => step.preparation === "INVERSION")?.id;
  const diffusion = reader(reading, firstOf("DIFFUSE"));
  const direction = ["x", "y", "z"].map((axis) => diffusion.number(`direction_${axis}`));
  const bValue = diffusion.text("b_value");
  const excitations = new Set(played.filter((step) => step.kind === "EXCITE").map((step) => step.id));
  const { middles, repetition } = repetitionOf(reading, position, excitations);
  const middleOf = (id: string | undefined) => (id === undefined ? null : (middles.get(id) ?? null));
  const before = middleOf(inversion);

  const state: MrStateLike = {
    fieldStrength: magnet && "fieldStrength" in magnet ? magnet.fieldStrength : null,
    imagingFrequency: whole.text("imaging_frequency"),
    sequence: sequence?.families,
    sequenceName: sequence?.name,
    acquisition: sequence?.acquisition,
    repetitionTime: milliseconds(repetition),
    echoTime: milliseconds(middleOf(firstOf("READ"))),
    inversionTime: before === null || before > 0 ? null : milliseconds(-before),
    flipAngle: reader(reading, firstOf("EXCITE")).text("flip_angle"),
    phaseEncoding: sequence?.phaseEncoding,
    sliceEncoding: sequence?.sliceEncoding,
    totalReadoutTime: textFor(reading.duration),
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
        at: milliseconds(middleOf(step.id)),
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

type Ct = NonNullable<RecordedWithLike["ct"]>;

const ctAt = ({ acquisition, contrastAgent, hardware, reconstruction }: Ct, reading: PositionReading): Drawing => {
  const { components } = hardware;
  const of = (kind: string) => reader(reading, components.find((one) => one.kind === kind)?.id);
  const [tube, gantry, table] = ["TUBE", "GANTRY", "TABLE"].map(of);
  const filters = components.flatMap((one) =>
    one.__typename === "CtFilter" && !reader(reading, one.id).isOff("in_beam")
      ? [[one.material || one.label || one.id, shown(one.thickness)].filter(Boolean).join(" ")]
      : [],
  );
  const lit: Record<string, string> = { TUBE: "tube", FILTER: "tube", GANTRY: "gantry", DETECTOR: "detector" };
  // Each was one view of the image that was solved from them all.
  const views = reading.combined
    .filter(({ how }) => how === "RECONSTRUCTED")
    .reduce((product, { of }) => product * (of ?? 1), reading.repeats);
  return {
    kind: "ct",
    state: {
      tubeVoltage: tube.text("voltage"),
      tubeCurrent: tube.text("current"),
      exposureTime: textFor(reading.duration),
      exposure: statedAs(reading, "TUBE_CHARGE"),
      focalSpot: tube.text("focal_spot"),
      filtration: filters.join(", ") || null,
      acquisition,
      pitch: table.number("pitch"),
      gantryTilt: gantry.text("tilt"),
      gantryAngle: gantry.text("angle"),
      sourceToDetector: gantry.text("source_to_detector"),
      sourceToIsocenter: gantry.text("source_to_isocenter"),
      sliceThickness: statedAs(reading, "SLICE_THICKNESS"),
      convolutionKernel: statedAs(reading, "RECONSTRUCTION_KERNEL"),
      projections: views > 1 ? views : null,
      doseIndex: statedAs(reading, "CT_DOSE_INDEX"),
      contrastAgent,
    },
    parts: [
      ...components.map((one) => section(one, reading, lit[one.kind])),
      ...(reconstruction ? [section({ ...reconstruction, kind: "RECONSTRUCTION", label: "Reconstruction" }, reading)] : []),
    ],
  };
};

type Em = NonNullable<RecordedWithLike["em"]>;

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
  const detector = reading.readout?.part ?? null;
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
      DETECTOR: joined(signal && (SIGNAL[signal] ?? words(signal)), one.id === detector ? textFor(reading.duration) : null),
      STAGE: joined(said.text("tilt") && `tilt ${said.text("tilt")}`, said.text("bias")),
      ION_COLUMN: joined("species" in one ? one.species : null, said.text("voltage")),
    };
    const unheard = one.kind === "DETECTOR" && detector !== null && detector !== one.id;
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
        caption: joined(statedAs(reading, "DOSE"), held.text("section_thickness")),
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

type Rig = NonNullable<RecordedWithLike["rig"]>;

/** What reaches one cell. Anything else outside of it is no patch clamp, and is not drawn as one. */
const ON_A_CELL: ReadonlySet<string> = new Set(["PATCH_PIPETTE", "SHARP"]);
const AMPLIFIES: ReadonlySet<string> = new Set(["HEADSTAGE", "AMPLIFIER"]);

/** What the signal went through after a part, itself included. */
const behind = (part: string, connections: Rig["hardware"]["connections"]): Set<string> => {
  const reached = new Set([part]);
  for (const one of reached) {
    for (const { source, target } of connections) if (source === one) reached.add(target);
  }
  return reached;
};

const rigAt = ({ hardware }: Rig, reading: PositionReading): Drawing | null => {
  const { components, connections } = hardware;
  const types = components.flatMap((one) =>
    "electrodeType" in one && one.electrodeType ? [one.electrodeType] : [],
  );
  if (types.length > 0 && !types.some((type) => ON_A_CELL.has(type))) return null;

  const recordedBy = reading.readout?.part;
  const wired = recordedBy == null ? null : behind(recordedBy, connections);
  const amplifiers = new Set(
    components
      .filter(({ id, kind }) => AMPLIFIES.has(kind) && (!wired || wired.has(id) || (wired.size === 1 && kind === "AMPLIFIER")))
      .map((one) => one.id),
  );
  // The level it was held at throughout; of steps in turn, the first.
  const held = (reading.readout?.held ?? [])
    .filter((one) => amplifiers.has(one.part) && isInEffect(one))
    .sort((a, b) => Number(b.relation === "AROUND") - Number(a.relation === "AROUND") || a.block - b.block);
  const amplifier = (name: string) => held.find((one) => one.settings.has(name))?.settings.get(name);
  const bath = reader(reading, components.find((one) => one.kind === "BATH")?.id);
  return {
    kind: "rig",
    state: {
      mode: textOf(amplifier("clamp")),
      holdingPotential: textFor(amplifier("voltage")),
      holdingCurrent: textFor(amplifier("current")),
      seriesResistance: statedAs(reading, "SERIES_RESISTANCE"),
      membraneCapacitance: statedAs(reading, "MEMBRANE_CAPACITANCE"),
      temperature: bath.text("temperature"),
    },
    parts: components.map((one) => section(one, reading, one.kind === "BATH" ? "bath" : undefined)),
  };
};

/** Null: nobody said what it was recorded with, or none of it was used there. */
export const drawingAt = (
  { recordedWith }: RecordedLike,
  reading: PositionReading,
  position: AxisCoords,
): Drawing | null => {
  if (recordedWith?.lightPath) {
    const path = recordedPathAt(recordedWith.lightPath, reading);
    return path && { kind: "light", path };
  }
  if (recordedWith?.mr) return mrAt(recordedWith.mr, reading, position);
  if (recordedWith?.em) return emAt(recordedWith.em, reading);
  if (recordedWith?.ct) return ctAt(recordedWith.ct, reading);
  if (recordedWith?.rig) return rigAt(recordedWith.rig, reading);
  return null;
};

/** The same for two positions exactly when they are drawn, and described, the same. */
export const drawingKey = (drawing: Drawing): string =>
  JSON.stringify(drawing, (key, value: unknown) => (key === "raw" ? undefined : value));
