import type { CtStateLike } from "@/core/data/scene/metadata/schematics/ctScene";
import type { EmPartLike, EmStateLike } from "@/core/data/scene/metadata/schematics/emScene";
import type { MrStateLike, MrStepLike } from "@/core/data/scene/metadata/schematics/mrScene";
import type { RigStateLike } from "@/core/data/scene/metadata/schematics/rigScene";
import { fieldRows, type InspectSection } from "@/core/data/scene/metadata/schematics/SchematicInspector";
import { plain, shown } from "@/core/data/scene/metadata/schematics/quantity";
import type { ClaimKind } from "@/mikro/api/graphql";
import type { AxisCoords } from "@/mikro/lib/coords/axisPath";
import {
  began,
  isHold,
  isLoop,
  isRead,
  lasted,
  recordedIn,
  turnLength,
  up,
  type Placed,
} from "@/mikro/lib/recording/blocks";
import { isInEffect, type HeldPart } from "@/mikro/lib/recording/reading";
import type { RecordedWithLike } from "@/mikro/lib/recording/recorded";
import {
  answerText,
  roleText,
  type Answer,
  type PositionReading,
  type RecordedLike,
} from "@/mikro/lib/recording/recordingAt";
import { merged, textOf } from "@/mikro/lib/recording/route";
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

const STEPS: Readonly<Record<string, MrStepLike["kind"]>> = {
  EXCITATION: "EXCITE",
  REFOCUSING: "REFOCUS",
  DIFFUSION: "DIFFUSE",
  SPOILING: "SPOIL",
};

const spoilingOf = (kinds: readonly string[]): string | null => {
  const [pulse, gradient] = [kinds.includes("MR_COIL"), kinds.includes("MR_GRADIENT")];
  if (pulse && gradient) return "RF_AND_GRADIENT";
  if (pulse) return "RF";
  return gradient ? "GRADIENT" : null;
};

type Pulse = { step: MrStepLike; seconds: number | null; held: HeldPart[] };

/**
 * What was played in the repetition a read is in, in order: a hold that says
 * what for is a pulse or a gradient, a read an echo. Times are of the middle,
 * in seconds from that of the excitation. And how long a repetition took.
 */
const repetitionOf = (reading: PositionReading, position: AxisCoords, echoTrain: number | null) => {
  const { readout } = reading;
  const around = readout ? up(readout.read) : [];
  const excites = ({ block }: Placed) => block.role === "EXCITATION";
  const turn =
    around.find((one) => isLoop(one) && recordedIn(one).some(excites)) ?? around[around.length - 1];
  if (!readout || !turn) return { played: [], repetition: null };
  const middleOf = (one: Placed): number | null => {
    // Listed first is not when: `at` is counted from the excitation, not from what came first.
    if (!one.block.at && one.parent === turn && !excites(one)) return null;
    const start = began(one, position, { since: turn, centred: true });
    return start === null ? null : start + (lasted(one, position) ?? 0) / 2;
  };
  const steps = recordedIn(turn).filter(
    (one) => one !== turn && (isRead(one) || (isHold(one) && one.block.role != null)),
  );
  const excitation = steps.find(excites);
  const zero = (excitation && middleOf(excitation)) ?? 0;
  const played = steps.map((one): Pulse => {
    const { block } = one;
    const held = readout.held.filter((part) => part.block === block.index);
    const textOfAny = (name: string) =>
      held.map((part) => textFor(part.settings.get(name))).find((text) => text !== null) ?? null;
    const middle = middleOf(one);
    const seconds = middle === null ? null : middle - zero;
    const role = block.role ?? null;
    const kind = isRead(one) ? "READ" : (STEPS[role ?? ""] ?? "PREPARE");
    return {
      seconds,
      held,
      step: {
        id: `block-${block.index}`,
        kind,
        preparation: kind === "PREPARE" ? role : null,
        at: milliseconds(seconds),
        flipAngle: textOfAny("flip_angle"),
        bValue: textOfAny("b_value"),
        echoTrainLength: kind === "READ" ? echoTrain : null,
        spoiling:
          kind === "SPOIL" ? spoilingOf((block.settings ?? []).map((part) => part.kind)) : null,
      },
    };
  });
  return { played, repetition: turnLength(turn, position) };
};

const mrAt = ({ hardware, sequence }: Mr, reading: PositionReading, position: AxisCoords): Drawing => {
  const components = hardware?.components ?? [];
  const magnet = components.find((one) => one.__typename === "MrMagnet");
  const whole = reader(reading, sequence?.id);
  const scanner = reader(reading, components.find((one) => one.kind === "SCANNER")?.id);
  const { played, repetition } = repetitionOf(reading, position, whole.number("echo_train_length"));
  const firstOf = (is: (step: MrStepLike) => boolean) => played.find(({ step }) => is(step));
  const inversion = firstOf((step) => step.preparation === "INVERSION")?.seconds ?? null;
  const own = played.find(({ step }) => step.id === `block-${reading.readout?.read.block.index}`);

  const weighting = firstOf((step) => step.kind === "DIFFUSE");
  const gradient = weighting?.held.find((part) => part.settings.has("b_value"));
  const bValue = weighting?.step.bValue ?? null;
  const direction = ["x", "y", "z"].flatMap((axis) => {
    const said = gradient?.settings.get(`direction_${axis}`)?.scalar;
    return said && "number" in said ? [said.number] : [];
  });

  const state: MrStateLike = {
    fieldStrength: magnet && "fieldStrength" in magnet ? magnet.fieldStrength : null,
    imagingFrequency: scanner.text("imaging_frequency"),
    sequence: sequence?.families,
    sequenceName: sequence?.name,
    acquisition: sequence?.acquisition,
    repetitionTime: milliseconds(repetition),
    echoTime: milliseconds(own?.seconds ?? null),
    inversionTime: inversion === null || inversion > 0 ? null : milliseconds(-inversion),
    flipAngle: firstOf((step) => step.kind === "EXCITE")?.step.flipAngle,
    phaseEncoding: sequence?.phaseEncoding,
    sliceEncoding: sequence?.sliceEncoding,
    totalReadoutTime: textFor(reading.duration),
    inPlaneAcceleration: whole.number("in_plane_acceleration"),
    multibandFactor: whole.number("multiband_factor"),
    diffusion: bValue === null ? null : { bValue, direction },
    steps: played.map(({ step }) => step),
  };

  const names = new Map(components.map((one) => [one.id, one.label || one.id]));
  // One coil played several pulses, each with settings of its own: those are said per pulse.
  const held = (reading.readout?.held ?? []).filter((part) => part.role === null);
  const lasting: PositionReading = { ...reading, ever: merged(held) };
  return {
    kind: "mr",
    state,
    parts: [
      ...played.flatMap(({ held, step }): InspectSection[] => {
        const role = held[0]?.role;
        if (!role) return [];
        return [
          {
            id: step.id,
            title: roleText(role),
            kind: held.map((part) => names.get(part.part) ?? part.part).join(", "),
            rows: held.flatMap((part) => settingRows(part.settings)),
          },
        ];
      }),
      ...components.map((one) => section(one, lasting, one === magnet ? "magnet" : undefined)),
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
