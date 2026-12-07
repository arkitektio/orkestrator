// Named TypeScript types for mikro's pint-like quantity scalars.
//
// These are referenced from `mikro.yml` (the `scalars:` codegen config) so the
// generated `graphql.ts` types each field with a meaningful name — `Duration`,
// `Length` — instead of `any`. They are string-based: the wire format carries the
// magnitude *and* unit together, e.g. "100 ms", "1 µm".
//
// Parse / format / unit-convert these via `@/lib/quantities` (`parseQuantity`,
// `formatQuantity`, `toBase`, `formatDisplay`) — never do arithmetic on them
// directly. This mirrors elektro's `elektro/api/scalars.ts`.

/** A quantity of time, e.g. "5 ms", "2 s" (e.g. TimepointView.timeSinceStart). */
export type Duration = string;

/** A length, e.g. "1 µm", "500 nm" (e.g. pixel sizes, emission/excitation wavelengths). */
export type Length = string;

/** A frequency, e.g. "50 Hz", "1 kHz" (e.g. LaserElement.repetitionRate). */
export type Frequency = string;

/** A power, e.g. "5 mW", "2 W" (e.g. LaserElement.power, BeamState.power). */
export type Power = string;

/**
 * A quantity of ANY dimension, e.g. "0.098 ns", "5 nm" (PhasorContext.binWidth /
 * .window, PhasorTransfer.min / .max). Unlike the scalars above, its dimension
 * is not fixed by the field — it follows the data: a MICROTIME axis' bin width
 * is a time, a SPECTRUM axis' is a length. Resolve the dimension from the
 * phasor's `axisType` and parse via `parseGenericQuantity` (`@/lib/quantities`).
 */
export type GenericQuantity = string;

// Acquisition-state quantities: the rig, MR and CT spokes of a coordinate
// anchor. Pint's short form, e.g. "-70 mV", "12 MΩ", "3 T", "9 deg".

/** A temperature, e.g. "309.15 K". */
export type Temperature = string;

/** An electric potential, e.g. "-70 mV", "120 kV". */
export type ElectricPotential = string;

/** An electric current, e.g. "50 pA", "200 mA". */
export type ElectricCurrent = string;

/** An electric charge, e.g. "100 mA·s" (a CT exposure, mAs). */
export type ElectricCharge = string;

/** A resistance, e.g. "12 MΩ" (series resistance). */
export type ElectricalResistance = string;

/** An ABSOLUTE capacitance, e.g. "25 pF" (whole-cell Cm). Not the specific
 * µF/cm² of `core/util/quantities`' "capacitance" dimension. */
export type Capacitance = string;

/** A magnetic flux density, e.g. "3 T" (an MR scanner's B0). */
export type MagneticFluxDensity = string;

/** A plane angle, e.g. "9 deg" (a flip angle, a gantry tilt). */
export type Angle = string;
