import type { FactKind, RecordedCtFragment, RecordedEmFragment, RecordedMrFragment } from "@/mikro/api/graphql";
import type { FactsLike } from "@/mikro/lib/facts/factsAt";
import type { FactValueLike } from "@/mikro/lib/facts/factValue";

/** Datasets as the server says them: what recorded them, and how it was set over the axes. */

type Said = string | number | boolean | FactValueLike;

const QUANTITY = /^-?[\d.]+(e-?\d+)? [a-zA-Z]/;
const value = (said: Said): FactValueLike => {
  if (typeof said === "number") return { __typename: "ConstantValue", number: said };
  if (typeof said === "boolean") return { __typename: "ConstantValue", flag: said };
  if (typeof said !== "string") return said;
  return QUANTITY.test(said) ? { __typename: "ConstantValue", quantity: said } : { __typename: "ConstantValue", text: said };
};
const facts = (said: [`${FactKind}`, string | null, Record<string, Said>][]): FactsLike["facts"] =>
  said.map(([kind, part, settings]) => ({
    kind: kind as FactKind,
    part,
    settings: Object.entries(settings).map(([name, one]) => ({ name, value: value(one) })),
  }));
const along = (axis: string, values: Partial<FactValueLike>): FactValueLike => ({ __typename: "ListValue", axes: [axis], ...values });

const EX = ["EXCITATION"];
const EM = ["EMISSION"];

/** A two-channel confocal: a laser, an emission filter and a detector per channel. */
export const CONFOCAL: FactsLike = {
  axisNames: ["c", "z", "y", "x"],
  shape: [2, 10, 512, 512],
  recording: {
    lightPath: {
      elements: [
        { id: "l405", kind: "LASER", label: "405 nm", nominal: { wavelength: "405 nm" } },
        { id: "l561", kind: "LASER", label: "561 nm", nominal: { wavelength: "561 nm" } },
        { id: "dichroic", kind: "BEAM_SPLITTER", label: "Dichroic" },
        { id: "scan", kind: "SCANNER", label: "Galvo" },
        { id: "obj", kind: "OBJECTIVE", label: "Plan Apo 60x", nominal: { magnification: 60, numericalAperture: 1.4, immersion: "OIL" } },
        { id: "stage", kind: "STAGE", label: "Stage", holds: { id: "dish", kind: "SAMPLE", label: "Dish" } },
        { id: "pinhole", kind: "PINHOLE", label: "Pinhole" },
        {
          id: "wheel",
          kind: "CHANGER",
          label: "Emission wheel",
          slots: [
            { name: "1", holds: { id: "f450", kind: "FILTER", label: "450/50", nominal: { bands: [{ min: "425 nm", max: "475 nm" }] } } },
            { name: "2", holds: { id: "f600", kind: "FILTER", label: "600/50", nominal: { bands: [{ min: "575 nm", max: "625 nm" }] } } },
          ],
        },
        { id: "pmt", kind: "DETECTOR", label: "PMT" },
        { id: "hyd", kind: "DETECTOR", label: "HyD" },
      ],
      edges: [
        { source: "l405", target: "dichroic", roles: EX },
        { source: "l561", target: "dichroic", roles: EX },
        { source: "dichroic", target: "scan", roles: EX, via: "REFLECTED" },
        { source: "scan", target: "obj", roles: EX },
        { source: "obj", target: "stage", roles: EX },
        { source: "stage", target: "obj", roles: EM },
        { source: "obj", target: "scan", roles: EM },
        { source: "scan", target: "dichroic", roles: EM },
        { source: "dichroic", target: "pinhole", roles: EM, via: "TRANSMITTED" },
        { source: "pinhole", target: "wheel", roles: EM },
        { source: "wheel", target: "pmt", roles: EM },
        { source: "wheel", target: "hyd", roles: EM },
      ],
    },
  },
  facts: facts([
    ["LABEL", null, { value: along("c", { texts: ["DAPI", "mCherry"] }) }],
    ["RECORDED_BY", null, { value: along("c", { texts: ["pmt", "hyd"] }) }],
    ["LASER", "l405", { on: along("c", { flags: [true, false] }), power: { __typename: "LinearValue", axis: "z", start: "5 milliwatt", stop: "14 milliwatt" } }],
    ["LASER", "l561", { on: along("c", { flags: [false, true] }), power: "12 milliwatt" }],
    ["CHANGER", "wheel", { slot: along("c", { texts: ["1", "2"] }) }],
    ["PINHOLE", "pinhole", { diameter: "50 micrometer" }],
    ["DETECTOR", "pmt", { voltage: "700 volt" }],
    ["DETECTOR", "hyd", { gain: 100 }],
    ["SAMPLE", "dish", { temperature: "37 degree_Celsius" }],
  ]),
};

const mrStep = (kind: string, id: string, more: object = {}) => ({ __typename: "MrPlayedStep", id, kind, inferred: false, ...more });
const MR_HARDWARE = {
  components: [
    { __typename: "MrMagnet", id: "magnet", kind: "MAGNET", label: "Prisma", manufacturer: "Siemens", fieldStrength: "3 T", bore: "60 cm" },
    { __typename: "MrCoil", id: "body", kind: "COIL", label: "Body", transmits: true, receives: false },
    { __typename: "MrCoil", id: "head", kind: "COIL", label: "Head 64", transmits: false, receives: true, channels: 64 },
  ],
};

/** An inversion-prepared 3D gradient echo. */
export const MPRAGE: FactsLike = {
  axisNames: ["z", "y", "x"],
  shape: [176, 256, 256],
  recording: {
    mr: {
      hardware: MR_HARDWARE,
      sequence: {
        id: "sequence",
        name: "tfl3d1_16ns",
        families: ["GRADIENT_RECALLED", "INVERSION_RECOVERY"],
        acquisition: "THREE_D",
        phaseEncoding: { axis: "y", reversed: false },
        without: [],
        steps: [
          mrStep("PREPARE", "inversion", { preparation: "INVERSION" }),
          mrStep("PREPARE", "fat", { preparation: "FAT_SUPPRESSION" }),
          mrStep("EXCITE", "excite", { component: "body" }),
          mrStep("READ", "read", { component: "head" }),
          mrStep("SPOIL", "spoil", { spoiling: "RF_AND_GRADIENT", inferred: true }),
        ],
      },
    } as unknown as RecordedMrFragment,
  },
  facts: facts([
    ["MR_SEQUENCE", "sequence", { repetition_time: "2300 millisecond", imaging_frequency: "123.25 megahertz", in_plane_acceleration: 2 }],
    ["MR_PREPARE", "inversion", { at: "-900 millisecond" }],
    ["MR_EXCITE", "excite", { flip_angle: "9 degree" }],
    ["MR_READ", "read", { at: "2.98 millisecond" }],
  ]),
};

/** A diffusion-weighted echo-planar series: the weighting and its direction change over time. */
export const DWI: FactsLike = {
  axisNames: ["t", "z", "y", "x"],
  shape: [3, 60, 128, 128],
  recording: {
    mr: {
      hardware: MR_HARDWARE,
      sequence: {
        id: "sequence",
        name: "ep2d_diff",
        families: ["SPIN_ECHO", "ECHO_PLANAR"],
        acquisition: "TWO_D",
        phaseEncoding: { axis: "y", reversed: true },
        without: [],
        steps: [
          mrStep("PREPARE", "fat", { preparation: "FAT_SUPPRESSION" }),
          mrStep("EXCITE", "excite"),
          mrStep("DIFFUSE", "diffuse"),
          mrStep("REFOCUS", "refocus", { inferred: true }),
          mrStep("READ", "read"),
        ],
      },
    } as unknown as RecordedMrFragment,
  },
  facts: facts([
    ["MR_SEQUENCE", "sequence", { repetition_time: "3200 millisecond", multiband_factor: 3 }],
    ["MR_EXCITE", "excite", { flip_angle: "90 degree" }],
    [
      "MR_DIFFUSE",
      "diffuse",
      {
        b_value: along("t", { numbers: [0, 1000, 2000], unit: "second / millimeter ** 2" }),
        direction_x: along("t", { numbers: [0, 0.7, 0] }),
        direction_y: along("t", { numbers: [0, 0.1, 1] }),
        direction_z: along("t", { numbers: [0, 0.7, 0] }),
      },
    ],
    ["MR_READ", "read", { at: "89 millisecond", duration: "45.6 millisecond", echo_train_length: 96 }],
  ]),
};

const em = (kind: string, id: string, label: string, more: object = {}) => ({ id, kind, label, manufacturer: null, model: null, ...more });

/** A cryo tilt series on a transmission microscope. */
export const TILT_SERIES: FactsLike = {
  axisNames: ["t", "y", "x"],
  shape: [41, 4096, 4096],
  recording: {
    em: {
      mode: "TEM",
      specimen: { __typename: "EmSpecimen", id: "lamella", label: "Lamella 3", sectioning: null },
      hardware: {
        components: [
          em("MICROSCOPE", "krios", "Titan Krios"),
          em("SOURCE", "gun", "X-FEG", { emitter: "SCHOTTKY" }),
          em("LENS", "c2", "C2", { role: "CONDENSER" }),
          em("APERTURE", "c2ap", "C2 aperture", { role: "CONDENSER", diameter: "50 µm" }),
          em("STAGE", "stage", "Compustage", { maxTilt: "70 deg", cryo: true }),
          em("LENS", "objective", "Objective", { role: "OBJECTIVE" }),
          em("PHASE_PLATE", "vpp", "Volta phase plate"),
          em("LENS", "projector", "Projector", { role: "PROJECTOR" }),
          em("ENERGY_FILTER", "filter", "BioQuantum", { inColumn: false }),
          em("DETECTOR", "k3", "K3", { detectorType: "DIRECT_ELECTRON" }),
        ],
      },
    } as unknown as RecordedEmFragment,
  },
  facts: facts([
    ["EM_SOURCE", "gun", { voltage: "300 kilovolt" }],
    ["EM_LENS", "objective", { defocus: "-3.5 micrometer" }],
    ["EM_LENS", "projector", { magnification: 53000 }],
    ["EM_PHASE_PLATE", "vpp", { in_beam: false }],
    ["EM_ENERGY_FILTER", "filter", { energy_width: "20 electron_volt" }],
    ["EM_DETECTOR", "k3", { exposure: "0.5 second", counting: true }],
    ["EM_STAGE", "stage", { tilt: { __typename: "LinearValue", axis: "t", start: "-60 degree", stop: "60 degree" } }],
    ["EM_SPECIMEN", "lamella", { temperature: "80 kelvin", dose: "3 elementary_charge / angstrom ** 2" }],
  ]),
};

/** Two detectors of a scanning transmission microscope, a channel each. */
export const STEM: FactsLike = {
  axisNames: ["c", "y", "x"],
  shape: [2, 1024, 1024],
  recording: {
    em: {
      mode: "STEM",
      specimen: null,
      hardware: {
        components: [
          em("SOURCE", "gun", "Cold FEG"),
          em("MONOCHROMATOR", "mono", "Monochromator"),
          em("LENS", "condenser", "Condenser", { role: "CONDENSER" }),
          em("CORRECTOR", "cs", "Probe corrector", { role: "CONDENSER", corrects: ["SPHERICAL"] }),
          em("LENS", "objective", "Objective", { role: "OBJECTIVE" }),
          em("STAGE", "stage", "Stage"),
          em("DETECTOR", "haadf", "HAADF"),
          em("DETECTOR", "bf", "BF"),
        ],
      },
    } as unknown as RecordedEmFragment,
  },
  facts: facts([
    ["RECORDED_BY", null, { value: along("c", { texts: ["haadf", "bf"] }) }],
    ["EM_SOURCE", "gun", { voltage: "200 kilovolt", current: "50 picoampere" }],
    ["EM_LENS", "objective", { convergence_angle: "25 milliradian" }],
    ["EM_DETECTOR", "haadf", { signal: "HIGH_ANGLE_DARK_FIELD", dwell_time: "10 microsecond" }],
    ["EM_DETECTOR", "bf", { signal: "BRIGHT_FIELD", dwell_time: "10 microsecond" }],
  ]),
};

/** A block milled by an ion beam and imaged section by section. */
export const FIB_SEM: FactsLike = {
  axisNames: ["c", "z", "y", "x"],
  shape: [2, 800, 2048, 2048],
  recording: {
    em: {
      mode: "SEM",
      specimen: { __typename: "EmSpecimen", id: "block", label: "Resin block", sectioning: "ION_BEAM" },
      hardware: {
        components: [
          em("SOURCE", "gun", "Gemini"),
          em("LENS", "condenser", "Condenser", { role: "CONDENSER" }),
          em("APERTURE", "aperture", "Aperture"),
          em("LENS", "objective", "Objective", { role: "OBJECTIVE" }),
          em("STAGE", "stage", "Stage"),
          em("DETECTOR", "se", "SE2"),
          em("DETECTOR", "esb", "EsB"),
          em("ION_COLUMN", "fib", "FIB", { species: "Ga" }),
        ],
      },
    } as unknown as RecordedEmFragment,
  },
  facts: facts([
    ["EM_SOURCE", "gun", { voltage: "1.5 kilovolt", current: "1 nanoampere" }],
    ["EM_LENS", "objective", { working_distance: "5 millimeter" }],
    ["EM_STAGE", "stage", { tilt: "54 degree" }],
    ["EM_DETECTOR", "se", { signal: "SECONDARY" }],
    ["EM_DETECTOR", "esb", { signal: "BACKSCATTERED" }],
    ["EM_ION_COLUMN", "fib", { voltage: "30 kilovolt", current: "700 picoampere" }],
    ["EM_SPECIMEN", "block", { section_thickness: "8 nanometer" }],
  ]),
};

const ct = (kind: string, id: string, label: string, more: object = {}) => ({ id, kind, label, manufacturer: null, model: null, ...more });

/** The projections of a micro-CT, before anything was reconstructed: the tube goes round with `t`. */
export const PROJECTIONS: FactsLike = {
  axisNames: ["t", "y", "x"],
  shape: [361, 512, 512],
  recording: {
    ct: {
      acquisition: "SEQUENCED",
      contrastAgent: "Iohexol",
      reconstruction: { __typename: "CtReconstruction", id: "image", method: "FILTERED_BACK_PROJECTION" },
      hardware: {
        components: [
          ct("SCANNER", "scanner", "Scanner"),
          ct("TUBE", "tube", "Tube", { __typename: "CtTube", anode: "W" }),
          ct("FILTER", "al", "Aluminium", { __typename: "CtFilter", material: "Al", thickness: "0.5 mm" }),
          ct("FILTER", "cu", "Copper", { __typename: "CtFilter", material: "Cu", thickness: "0.1 mm" }),
          ct("GANTRY", "gantry", "Gantry", { __typename: "CtGantry", bore: "70 cm" }),
          ct("TABLE", "table", "Table"),
          ct("DETECTOR", "detector", "Detector", { __typename: "CtDetector", rows: 64 }),
        ],
      },
    } as unknown as RecordedCtFragment,
  },
  facts: facts([
    ["CT_SCANNER", "scanner", { dose_index: "45.3 milligray" }],
    ["CT_TUBE", "tube", { voltage: "120 kilovolt", current: "200 milliampere", exposure: "500 millisecond", charge: "100 milliampere * second" }],
    ["CT_FILTER", "cu", { in_beam: false }],
    ["CT_GANTRY", "gantry", { angle: { __typename: "LinearValue", axis: "t", start: "0 degree", step: "1 degree" }, source_to_detector: "1085.6 millimeter" }],
    ["CT_RECONSTRUCTION", "image", { kernel: "STANDARD", slice_thickness: "1.25 millimeter", projections: 361 }],
  ]),
};
