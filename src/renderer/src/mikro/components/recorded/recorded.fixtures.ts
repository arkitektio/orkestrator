import {
  DetectorMode,
  type RecordedCtFragment,
  type RecordedEmFragment,
  type RecordedMrFragment,
  type RecordedRigFragment,
} from "@/mikro/api/graphql";
import type { RecordedLike } from "@/mikro/lib/recording/recordingAt";
import {
  along,
  block,
  hold,
  loop,
  of,
  ramp,
  raw,
  read,
  reconstruction,
  recording,
} from "@/mikro/lib/recording/testing";

/** Datasets as the server says them: what recorded them, and what was held, repeated and read. */

const EX = ["EXCITATION"];
const EM = ["EMISSION"];

/** A two-channel confocal: a laser, an emission filter and a detector per channel. */
export const CONFOCAL: RecordedLike = {
  axisNames: ["c", "z", "y", "x"],
  shape: [2, 10, 512, 512],
  recordedWith: {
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
        { id: "pmt", kind: "DETECTOR", label: "PMT", nominal: { modes: [DetectorMode.Integrating] } },
        { id: "hyd", kind: "DETECTOR", label: "HyD", nominal: { modes: [DetectorMode.Integrating, DetectorMode.Counting] } },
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
  // One channel after the other in every slice.
  recording: recording(
    hold([of("PINHOLE", "pinhole", { diameter: "50 micrometer" }), of("SAMPLE", "dish", { temperature: "37 degree_Celsius" })], {}, [
      loop(["z"], [
        hold([of("CHANGER", "wheel", { slot: "1" }), of("LASER", "l405", { power: ramp("z", "5 milliwatt", { stop: "14 milliwatt" }) })], {}, [
          read("pmt", { into: { c: 0 }, settings: [of("DETECTOR", "pmt", { voltage: "700 volt" })] }),
        ]),
        hold([of("CHANGER", "wheel", { slot: "2" }), of("LASER", "l561", { power: "12 milliwatt" })], {}, [
          read("hyd", { into: { c: 1 }, settings: [of("DETECTOR", "hyd", { gain: 100, mode: "COUNTING" })] }),
        ]),
      ], { how: "IN_TURN" }),
    ]),
  ),
};

const MR_HARDWARE = {
  components: [
    { __typename: "MrScanner", id: "scanner", kind: "SCANNER", label: "Prisma" },
    { __typename: "MrGradient", id: "gradients", kind: "GRADIENT", label: "Gradients" },
    { __typename: "MrMagnet", id: "magnet", kind: "MAGNET", label: "Magnet", manufacturer: "Siemens", fieldStrength: "3 T", bore: "60 cm" },
    { __typename: "MrCoil", id: "body", kind: "COIL", label: "Body", transmits: true, receives: false },
    { __typename: "MrCoil", id: "head", kind: "COIL", label: "Head 64", transmits: false, receives: true, channels: 64 },
  ],
};

/** An inversion-prepared 3D gradient echo: every inversion is followed by a train of 176 small pulses. */
export const MPRAGE: RecordedLike = {
  axisNames: ["z", "y", "x"],
  shape: [176, 256, 256],
  recordedWith: { mr: { hardware: MR_HARDWARE, contrastAgent: null } as unknown as RecordedMrFragment },
  recording: recording(
    hold([of("MR_SCANNER", "scanner", { imaging_frequency: "123.25 megahertz" })], {}, [
      reconstruction(
        [
          raw("ky", 128, ["y"], { acceleration: 2 }),
          raw("kz", 176, ["z"], { centerIndex: 88 }),
          raw("kx", 512, ["x"], { oversampling: 2 }),
        ],
        [
          loop(["ky"], [
            hold([of("MR_COIL", "body", { flip_angle: "180 degree" })], { role: "INVERSION", at: "0 millisecond" }),
            loop(["kz"], [
              hold([of("MR_COIL", "body")], { role: "FAT_SUPPRESSION" }),
              hold([of("MR_COIL", "body", { flip_angle: "9 degree" })], { role: "EXCITATION", at: "0 millisecond", duration: "1 millisecond" }),
              read("head", { at: "2.98 millisecond", gives: ["kx"] }),
              hold([of("MR_COIL", "body"), of("MR_GRADIENT", "gradients")], { role: "SPOILING" }),
            ], { at: "284 millisecond", every: "7 millisecond", how: "IN_TURN" }),
          ], { every: "2300 millisecond", how: "IN_TURN" }),
        ],
        { method: "GRAPPA" },
      ),
    ]),
    { stated: [["SEQUENCE", null, "tfl3d1_16ns"], ["SEQUENCE", null, "GRADIENT_RECALLED, INVERSION_RECOVERY", "family"]] },
  ),
};

/** A diffusion-weighted echo-planar series: the weighting and its direction change over time. */
export const DWI: RecordedLike = {
  axisNames: ["t", "z", "y", "x"],
  shape: [3, 60, 128, 128],
  recordedWith: { mr: { hardware: MR_HARDWARE, contrastAgent: null } as unknown as RecordedMrFragment },
  recording: recording(
    loop(["t"], [
      reconstruction(
        [raw("ky", 96, ["y"], { fraction: 0.75, centerIndex: 32, reversed: true }), raw("kx", 128, ["x"])],
        [
          loop(["z"], [
            hold([of("MR_COIL", "body", { flip_angle: "90 degree", multiband_factor: 3 })], { role: "EXCITATION", at: "0 millisecond", duration: "2 millisecond" }),
            hold(
              [
                of("MR_GRADIENT", "gradients", {
                  b_value: along("t", { numbers: [0, 1000, 2000], unit: "second / millimeter ** 2" }),
                  direction_x: along("t", { numbers: [0, 0.7, 0] }),
                  direction_y: along("t", { numbers: [0, 0.1, 1] }),
                  direction_z: along("t", { numbers: [0, 0.7, 0] }),
                }),
              ],
              { role: "DIFFUSION" },
            ),
            loop(["ky"], [
              read("head", { gives: ["kx"], settings: [of("MR_COIL", "head", { pixel_bandwidth: "2003 hertz" })] }),
            ], { at: "73 millisecond", every: "0.5 millisecond" }),
          ], { starts: along("z", { numbers: Array.from({ length: 60 }, (_, z) => (z % 20) * 160), unit: "millisecond" }), how: "IN_TURN" }),
        ],
      ),
    ], { every: "3200 millisecond" }),
    { stated: [["SEQUENCE", null, "ep2d_diff"], ["SEQUENCE", null, "SPIN_ECHO, ECHO_PLANAR", "family"]] },
  ),
};

/** Structured illumination: nine pictures of stripes, three ways round, are one image. */
export const SIM: RecordedLike = {
  axisNames: ["z", "y", "x"],
  shape: [12, 2048, 2048],
  recordedWith: {
    lightPath: {
      elements: [
        { id: "l488", kind: "LASER", label: "488 nm", nominal: { wavelength: "488 nm" } },
        { id: "grating", kind: "MODULATOR", label: "Grating" },
        { id: "obj", kind: "OBJECTIVE", label: "Plan Apo 100x" },
        { id: "sample", kind: "SAMPLE" },
        { id: "cam", kind: "CCD", label: "Camera" },
      ],
      edges: [
        { source: "l488", target: "grating", roles: EX },
        { source: "grating", target: "obj", roles: EX },
        { source: "obj", target: "sample", roles: EX },
        { source: "sample", target: "obj", roles: EM },
        { source: "obj", target: "cam", roles: EM },
      ],
    },
  },
  recording: recording(
    hold([of("LASER", "l488", { power: "5 milliwatt" })], {}, [
      loop(["z"], [
        reconstruction(
          [
            raw("angle", 3, ["y", "x"]),
            raw("phase", 3, ["y", "x"]),
            raw("row", 1024, ["y"], { by: "FOURIER" }),
            raw("column", 1024, ["x"], { by: "FOURIER" }),
          ],
          [
            loop(["angle", "phase"], [
              hold([of("MODULATOR", "grating", { angle: along("angle", { numbers: [0, 60, 120], unit: "degree" }) })], {}, [
                read("cam", { gives: ["row", "column"], duration: "50 millisecond" }),
              ]),
            ], { every: "60 millisecond" }),
          ],
          { method: "Wiener", corrections: ["bleaching"] },
        ),
      ], { every: "1 second" }),
    ]),
  ),
};

const em = (kind: string, id: string, label: string, more: object = {}) => ({ id, kind, label, manufacturer: null, model: null, ...more });

/** A cryo tilt series on a transmission microscope. */
export const TILT_SERIES: RecordedLike = {
  axisNames: ["t", "y", "x"],
  shape: [41, 4096, 4096],
  recordedWith: {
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
  recording: recording(
    hold(
      [
        of("EM_SOURCE", "gun", { voltage: "300 kilovolt" }),
        of("EM_LENS", "objective", { defocus: "-3.5 micrometer" }),
        of("EM_LENS", "projector", { magnification: 53000 }),
        of("EM_PHASE_PLATE", "vpp", { in_beam: false }),
        of("EM_ENERGY_FILTER", "filter", { energy_width: "20 electron_volt" }),
        of("EM_SPECIMEN", "lamella", { temperature: "80 kelvin" }),
      ],
      {},
      [
        loop(["t"], [
          hold([of("EM_STAGE", "stage", { tilt: ramp("t", "-60 degree", { stop: "60 degree" }) })], {}, [
            read("k3", { duration: "0.5 second", settings: [of("EM_DETECTOR", "k3", { counting: true })] }),
          ]),
        ]),
      ],
    ),
    { stated: [["DOSE", "lamella", "3 elementary_charge / angstrom ** 2"]] },
  ),
};

/** Two detectors of a scanning transmission microscope, a channel each. */
export const STEM: RecordedLike = {
  axisNames: ["c", "y", "x"],
  shape: [2, 1024, 1024],
  recordedWith: {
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
  recording: recording(
    hold([of("EM_SOURCE", "gun", { voltage: "200 kilovolt", current: "50 picoampere" }), of("EM_LENS", "objective", { convergence_angle: "25 milliradian" })], {}, [
      loop(["y", "x"], [
        read("haadf", { into: { c: 0 }, gives: [], duration: "10 microsecond", settings: [of("EM_DETECTOR", "haadf", { signal: "HIGH_ANGLE_DARK_FIELD" })] }),
        read("bf", { into: { c: 1 }, gives: [], duration: "10 microsecond", settings: [of("EM_DETECTOR", "bf", { signal: "BRIGHT_FIELD" })] }),
      ], { how: "TOGETHER" }),
    ]),
  ),
};

/** A block milled by an ion beam and imaged section by section. */
export const FIB_SEM: RecordedLike = {
  axisNames: ["c", "z", "y", "x"],
  shape: [2, 800, 2048, 2048],
  recordedWith: {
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
  // The ion beam takes a section off after every picture.
  recording: recording(
    hold(
      [
        of("EM_SOURCE", "gun", { voltage: "1.5 kilovolt", current: "1 nanoampere" }),
        of("EM_LENS", "objective", { working_distance: "5 millimeter" }),
        of("EM_STAGE", "stage", { tilt: "54 degree" }),
        of("EM_SPECIMEN", "block", { section_thickness: "8 nanometer" }),
      ],
      {},
      [
        loop(["z"], [
          block("TOGETHER", [
            read("se", { into: { c: 0 }, settings: [of("EM_DETECTOR", "se", { signal: "SECONDARY" })] }),
            read("esb", { into: { c: 1 }, settings: [of("EM_DETECTOR", "esb", { signal: "BACKSCATTERED" })] }),
          ]),
          hold([of("EM_ION_COLUMN", "fib", { voltage: "30 kilovolt", current: "700 picoampere" })], { duration: "20 second" }),
        ], { how: "IN_TURN" }),
      ],
    ),
  ),
};

const ct = (kind: string, id: string, label: string, more: object = {}) => ({ id, kind, label, manufacturer: null, model: null, ...more });

const CT_HARDWARE = {
  components: [
    ct("SCANNER", "scanner", "Scanner"),
    ct("TUBE", "tube", "Tube", { __typename: "CtTube", anode: "W" }),
    ct("FILTER", "al", "Aluminium", { __typename: "CtFilter", material: "Al", thickness: "0.5 mm" }),
    ct("FILTER", "cu", "Copper", { __typename: "CtFilter", material: "Cu", thickness: "0.1 mm" }),
    ct("GANTRY", "gantry", "Gantry", { __typename: "CtGantry", bore: "70 cm" }),
    ct("TABLE", "table", "Table"),
    ct("DETECTOR", "detector", "Detector", { __typename: "CtDetector", rows: 64 }),
  ],
};

/** The projections of a micro-CT, before anything was reconstructed: the tube goes round with `t`. */
export const PROJECTIONS: RecordedLike = {
  axisNames: ["t", "y", "x"],
  shape: [361, 512, 512],
  recordedWith: {
    ct: {
      acquisition: "SEQUENCED",
      contrastAgent: "Iohexol",
      hardware: CT_HARDWARE,
    } as unknown as RecordedCtFragment,
  },
  recording: recording(
    hold([of("CT_FILTER", "cu", { in_beam: false })], {}, [
      loop(["t"], [
        hold(
          [
            of("CT_TUBE", "tube", { voltage: "120 kilovolt", current: "200 milliampere" }),
            of("CT_GANTRY", "gantry", { angle: ramp("t", "0 degree", { step: "1 degree" }), source_to_detector: "1085.6 millimeter" }),
          ],
          {},
          [loop([], [read("detector", { duration: "500 millisecond" })], { times: 4, combined: "MEAN" })],
        ),
      ]),
    ]),
    {
      stated: [
        ["CT_DOSE_INDEX", null, "45.3 milligray"],
        ["TUBE_CHARGE", "tube", "100 milliampere * second"],
      ],
    },
  ),
};

/** The slices of a hospital's CT: the tube went round, and each was calculated from all it saw. */
export const CT_SLICES: RecordedLike = {
  axisNames: ["z", "y", "x"],
  shape: [40, 512, 512],
  recordedWith: {
    ct: { acquisition: "SPIRAL", contrastAgent: null, hardware: CT_HARDWARE } as unknown as RecordedCtFragment,
  },
  recording: recording(
    hold(
      [
        of("CT_TUBE", "tube", { voltage: "120 kilovolt", current: ramp("z", "180 milliampere", { step: "2 milliampere" }) }),
        of("CT_TABLE", "table", { pitch: 0.9 }),
      ],
      {},
      [
        loop(["z"], [
          reconstruction(
            [raw("angle", 984, ["y", "x"], { by: "PROJECTION" }), raw("detector", 888, ["y", "x"], { by: "PROJECTION" })],
            [loop(["angle"], [read("detector", { gives: ["detector"] })], { every: "0.5 millisecond" })],
            { method: "FILTERED_BACK_PROJECTION", kernel: "STANDARD", corrections: ["beam hardening"] },
          ),
        ]),
      ],
    ),
    { stated: [["SLICE_THICKNESS", null, "1.25 millimeter"]] },
  ),
};

/** One pixel of a STED channel: excite, deplete, and listen until long after. */
export const STED: RecordedLike = {
  axisNames: ["y", "x"],
  shape: [64, 64],
  recordedWith: {
    lightPath: {
      elements: [
        { id: "l640", kind: "LASER", label: "640 nm" },
        { id: "l775", kind: "LASER", label: "775 nm" },
        { id: "bleach", kind: "LASER", label: "405 nm" },
        { id: "sample", kind: "SAMPLE" },
        { id: "apd", kind: "DETECTOR", label: "APD" },
      ],
      edges: [
        { source: "l640", target: "sample" },
        { source: "l775", target: "sample" },
        { source: "bleach", target: "sample" },
        { source: "sample", target: "apd", roles: EM },
      ],
    },
  },
  recording: recording(
    block("IN_TURN", [
      hold([of("LASER", "bleach", { power: "9 milliwatt" })], { duration: "1 second", role: "MANIPULATION" }),
      loop(["y", "x"], [
        hold([of("LASER", "l640", { power: "1 milliwatt" })], { duration: "100 picosecond", role: "EXCITATION" }),
        hold([of("LASER", "l775", { power: "200 milliwatt" })], { at: "100 picosecond", duration: "600 picosecond", role: "DEPLETION" }),
        read("apd", { gives: [], at: "750 picosecond", duration: "8 nanosecond" }),
      ], { how: "TOGETHER", every: "10 microsecond" }),
    ]),
    { startedAt: "2026-12-01T10:00:00+00:00" },
  ),
};

const rig = (kind: string, id: string, label: string, more: object = {}) => ({ id, kind, label, manufacturer: null, model: null, ...more });

/** A patched cell stepped to a higher voltage from one sweep to the next, a drug from the third on. */
export const PATCHED: RecordedLike = {
  axisNames: ["sweep", "t"],
  shape: [4, 20000],
  recordedWith: {
    rig: {
      hardware: {
        components: [
          rig("ELECTRODE", "pipette", "Pipette", { __typename: "RigElectrode", electrodeType: "PATCH_PIPETTE", resistance: "5 MΩ" }),
          rig("HEADSTAGE", "headstage", "Headstage"),
          rig("AMPLIFIER", "amplifier", "MultiClamp 700B"),
          rig("BATH", "bath", "Bath"),
        ],
        connections: [
          { source: "pipette", target: "headstage" },
          { source: "headstage", target: "amplifier" },
        ],
      },
    } as unknown as RecordedRigFragment,
  },
  recording: recording(
    hold(
      [
        of("RIG_AMPLIFIER", "amplifier", { clamp: "VOLTAGE_CLAMP", low_pass: "10 kilohertz" }),
        of("RIG_BATH", "bath", { temperature: "32 degree_Celsius", solution: along("sweep", { texts: ["ACSF", "ACSF", "TTX", "TTX"] }) }),
      ],
      {},
      [
        loop(["sweep"], [
          read("headstage", { gives: ["t"], duration: "1 second" }),
          block("IN_TURN", [
            hold([of("RIG_HEADSTAGE", "headstage", { voltage: "-70 millivolt" })], { duration: "100 millisecond" }),
            hold([of("RIG_HEADSTAGE", "headstage", { voltage: ramp("sweep", "-60 millivolt", { step: "20 millivolt" }) })], { at: "100 millisecond", duration: "500 millisecond" }),
            hold([of("RIG_HEADSTAGE", "headstage", { voltage: "-70 millivolt" })], { at: "600 millisecond", duration: "400 millisecond" }),
          ]),
        ], { how: "TOGETHER", every: "5 second" }),
      ],
    ),
    {
      stated: [
        ["SERIES_RESISTANCE", "headstage", along("sweep", { numbers: [12, 12, 13, 15], unit: "megaohm" })],
        ["MEMBRANE_CAPACITANCE", null, "25 picofarad"],
      ],
    },
  ),
};
