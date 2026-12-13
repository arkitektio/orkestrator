import {
  BoundsTransform,
  CellInput,
  CompartmentInput,
  ConnectionInput,
  CoordInput,
  DetailNeuronModelFragment,
  DistributionKind,
  InputPortInput,
  IonField,
  IonInput,
  IonStyle,
  MechanismParamInput,
  ModelConfigInput,
  ModelField,
  SectionField,
  SectionInput,
  SectionParamMapInput,
} from "../api/graphql";
import { toBase } from "@/core/util/quantities";

// The editor works on the `config` object read via `DetailNeuronModelFragment`.
// These aliases pin the exact runtime shapes so the serializer can map them to
// the GraphQL `*Input` types without leaking Apollo's `__typename` fields (which
// the server rejects on input variables).
export type EditableConfig = DetailNeuronModelFragment["config"];
export type EditableCells = EditableConfig["cells"];
export type EditableCell = EditableCells[number];
export type EditableSection = EditableCell["topology"]["sections"][number];
export type EditableCompartment = EditableCell["biophysics"]["compartments"][number];
export type EditableSectionParam = EditableCompartment["sectionParams"][number];
export type EditableIon = EditableCompartment["ions"][number];
export type EditableBounds = NonNullable<EditableSectionParam["bounds"]>;
export type EditableMechanismPin = EditableConfig["mechanisms"][number];
export type EditableMechanismParam = EditableConfig["mechanismParams"][number];
export type EditableInputPort = EditableConfig["inputs"][number];

/**
 * What `NeuronEditor.onSave` hands back: the (possibly edited) config. `cells`
 * is always present; the model-wide scalars/lists are carried through the editor
 * state so an edited model round-trips faithfully.
 */
export type EditableModelConfig = Pick<EditableConfig, "cells"> &
  Partial<EditableModelWide>;

/** The model-wide (non-`cells`) portion of the config the editor keeps as state. */
export type EditableModelWide = Pick<
  EditableConfig,
  | "temperature"
  | "vInit"
  | "label"
  | "ra"
  | "cm"
  | "ions"
  | "mechanisms"
  | "inputs"
  | "mechanismParams"
  | "trainables"
>;

// --- Serialization -------------------------------------------------------

const serializeCoord = (c: { x: string; y: string; z: string }): CoordInput => ({
  x: c.x,
  y: c.y,
  z: c.z,
});

const serializeConnection = (
  c: NonNullable<EditableSection["parent"]>,
): ConnectionInput => ({
  parent: c.parent,
  parentLocation: c.parentLocation,
  childEnd: c.childEnd,
});

const serializeSection = (section: EditableSection): SectionInput => {
  const input: SectionInput = {
    id: section.id,
    diam: section.diam,
    category: section.category,
    ...(section.parent ? { parent: serializeConnection(section.parent) } : {}),
  };
  // `length` is required by the server unless explicit coords are supplied.
  if (section.length != null) input.length = section.length;
  if (section.nseg != null) input.nseg = section.nseg;
  if (section.ra != null) input.ra = section.ra;
  if (section.cm != null) input.cm = section.cm;
  if (section.dLambda != null) input.dLambda = section.dLambda;
  if (section.coords && section.coords.length > 0) {
    input.coords = section.coords.map(serializeCoord);
  }
  if (section.trainables.length > 0) {
    input.trainables = section.trainables.map((t) => ({
      field: t.field,
      bounds: serializeBounds(t.bounds),
    }));
  }
  return input;
};

const serializeBounds = (b: EditableBounds) => ({ lower: b.lower, upper: b.upper, transform: b.transform });

const serializeIon = (ion: EditableIon): IonInput => ({
  ion: ion.ion,
  style: ion.style,
  ...(ion.reversalPotential != null ? { reversalPotential: ion.reversalPotential } : {}),
  ...(ion.internalConcentration != null
    ? { internalConcentration: ion.internalConcentration }
    : {}),
  ...(ion.externalConcentration != null
    ? { externalConcentration: ion.externalConcentration }
    : {}),
  trainables: ion.trainables.map((t) => ({ field: t.field, bounds: serializeBounds(t.bounds) })),
});

const serializeMechanismParam = (p: EditableMechanismParam): MechanismParamInput => ({
  mechanism: p.mechanism,
  param: p.param,
  value: p.value,
  ...(p.description != null ? { description: p.description } : {}),
  trainable: p.trainable,
  ...(p.trainable && p.bounds ? { bounds: serializeBounds(p.bounds) } : {}),
});

const serializeSectionParam = (p: EditableSectionParam): SectionParamMapInput => {
  const d = p.distribution;
  return {
    mechanism: p.mechanism,
    param: p.param,
    distribution: {
      kind: d.kind,
      ...(d.value != null ? { value: d.value } : {}),
      ...(d.proximalValue != null ? { proximalValue: d.proximalValue } : {}),
      ...(d.distalValue != null ? { distalValue: d.distalValue } : {}),
      ...(d.expression != null ? { expression: d.expression } : {}),
    },
    ...(p.description != null ? { description: p.description } : {}),
    trainable: p.trainable,
    ...(p.trainable && p.bounds
      ? { bounds: serializeBounds(p.bounds) }
      : {}),
  };
};

const serializeCompartment = (compartment: EditableCompartment): CompartmentInput => ({
  id: compartment.id,
  ...(compartment.color != null ? { color: [...compartment.color] } : {}),
  mechanisms: [...compartment.mechanisms],
  ions: compartment.ions.map(serializeIon),
  sectionParams: compartment.sectionParams.map(serializeSectionParam),
});

const serializeInputPort = (port: EditableInputPort): InputPortInput => ({
  id: port.id,
  kind: port.kind,
  cell: port.cell,
  location: port.location,
  position: port.position,
});

const serializeCell = (cell: EditableCell): CellInput => ({
  id: cell.id,
  topology: {
    sections: cell.topology.sections.map(serializeSection),
  },
  biophysics: {
    compartments: cell.biophysics.compartments.map(serializeCompartment),
  },
});

/**
 * Convert the editor's working model config into the `ModelConfigInput` the
 * server expects. Strips all `__typename` fields and forwards biophysics and
 * config scalars unchanged so an edited model round-trips faithfully.
 */
export const serializeModelConfig = (config: EditableModelConfig): ModelConfigInput => {
  const input: ModelConfigInput = {
    cells: config.cells.map(serializeCell),
  };
  if (config.temperature != null) input.temperature = config.temperature;
  if (config.vInit != null) input.vInit = config.vInit;
  if (config.label != null) input.label = config.label;
  if (config.ra != null) input.ra = config.ra;
  if (config.cm != null) input.cm = config.cm;
  if (config.ions != null) input.ions = config.ions.map(serializeIon);
  if (config.mechanisms != null) {
    input.mechanisms = config.mechanisms.map(({ name, hash }) => ({ name, hash }));
  }
  if (config.inputs != null) input.inputs = config.inputs.map(serializeInputPort);
  if (config.mechanismParams != null) {
    input.mechanismParams = config.mechanismParams.map(serializeMechanismParam);
  }
  if (config.trainables != null) {
    input.trainables = config.trainables.map((t) => ({ field: t.field, bounds: serializeBounds(t.bounds) }));
  }
  return input;
};

// --- Validation ----------------------------------------------------------

export interface ValidationIssue {
  level: "error" | "warning";
  code: string;
  message: string;
  cellId?: string;
  sectionId?: string;
}

export interface ValidationResult {
  ok: boolean;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
}

const isRoot = (section: EditableSection) => !section.parent;

const validateCell = (cell: EditableCell): ValidationIssue[] => {
  const issues: ValidationIssue[] = [];
  const sections = cell.topology.sections;
  const push = (
    level: ValidationIssue["level"],
    code: string,
    message: string,
    sectionId?: string,
  ) => issues.push({ level, code, message, cellId: cell.id, sectionId });

  if (sections.length === 0) {
    push("error", "EMPTY_CELL", `Cell "${cell.id}" has no sections.`);
    return issues;
  }

  // Duplicate ids make the parent graph ambiguous.
  const seen = new Set<string>();
  const dupes = new Set<string>();
  for (const s of sections) {
    if (seen.has(s.id)) dupes.add(s.id);
    seen.add(s.id);
  }
  dupes.forEach(id => push("error", "DUPLICATE_ID", `Duplicate section id "${id}".`, id));

  const byId = new Map(sections.map(s => [s.id, s] as const));
  const compartmentIds = new Set(cell.biophysics.compartments.map(c => c.id));

  // Per-section sanity + connection integrity.
  for (const s of sections) {
    if (s.length == null && (!s.coords || s.coords.length === 0)) {
      push("error", "NO_GEOMETRY", `Section "${s.id}" has neither length nor coords.`, s.id);
    }
    // `length`/`diam` are `Length` quantity strings ("10 µm"); compare in µm.
    const lengthUm = toBase(s.length, "length");
    if (s.length != null && !(lengthUm > 0)) {
      push("error", "BAD_LENGTH", `Section "${s.id}" has non-positive length (${s.length}).`, s.id);
    }
    if (!(toBase(s.diam, "length") > 0)) {
      push("error", "BAD_DIAM", `Section "${s.id}" has non-positive diameter (${s.diam}).`, s.id);
    }
    for (const t of s.trainables) {
      const name = `Section "${s.id}" trainable ${t.field.toLowerCase()}`;
      const geometry = t.field === SectionField.Length || t.field === SectionField.Diam;
      if (geometry && s.coords && s.coords.length > 0) {
        push("error", "TRAINABLE_GEOMETRY_COORDS", `${name}: its geometry comes from coords and cannot be trained.`, s.id);
      }
      const own = { [SectionField.Length]: s.length, [SectionField.Diam]: s.diam, [SectionField.Ra]: s.ra, [SectionField.Cm]: s.cm }[t.field];
      if (!geometry && own == null) {
        push("error", "TRAINABLE_NO_VALUE", `${name}: needs the section's own value.`, s.id);
      }
      const problem = boundsProblem(t.bounds);
      if (problem) push("error", "BAD_BOUNDS", `${name}: ${problem}.`, s.id);
    }
    if (s.category && compartmentIds.size > 0 && !compartmentIds.has(s.category)) {
      push(
        "warning",
        "UNKNOWN_COMPARTMENT",
        `Section "${s.id}" references compartment "${s.category}" which is not defined in biophysics.`,
        s.id,
      );
    }

    // A section has at most one parent connection under the singular `parent`
    // shape, so multi-parent is no longer representable.
    const c = s.parent;
    if (c) {
      if (c.parent === s.id) {
        push("error", "SELF_PARENT", `Section "${s.id}" is connected to itself.`, s.id);
      } else if (!byId.has(c.parent)) {
        push(
          "error",
          "ORPHAN_BRANCH",
          `Section "${s.id}" connects to parent "${c.parent}", which does not exist (disconnected branch).`,
          s.id,
        );
      }
      if (c.parentLocation < 0 || c.parentLocation > 1) {
        push(
          "error",
          "BAD_LOCATION",
          `Section "${s.id}" has connection location ${c.parentLocation} outside [0, 1].`,
          s.id,
        );
      }
    }
  }

  // Roots / connectivity.
  const roots = sections.filter(isRoot);
  if (roots.length === 0) {
    push("error", "NO_ROOT", `Cell "${cell.id}" has no root section (every section has a parent — likely a cycle).`);
  } else if (roots.length > 1) {
    push(
      "warning",
      "MULTIPLE_ROOTS",
      `Cell "${cell.id}" has ${roots.length} disconnected root sections (${roots.map(r => r.id).join(", ")}).`,
    );
  }

  // Reachability from roots over valid parent links — finds cycles and any
  // branch stranded by a bad/missing parent.
  const childrenOf = new Map<string, EditableSection[]>();
  for (const s of sections) {
    if (isRoot(s)) continue;
    const parent = s.parent!.parent;
    if (!byId.has(parent) || parent === s.id) continue; // already reported above
    if (!childrenOf.has(parent)) childrenOf.set(parent, []);
    childrenOf.get(parent)!.push(s);
  }

  const reachable = new Set<string>();
  const stack = roots.map(r => r.id);
  while (stack.length) {
    const id = stack.pop()!;
    if (reachable.has(id)) continue;
    reachable.add(id);
    for (const child of childrenOf.get(id) ?? []) stack.push(child.id);
  }

  for (const s of sections) {
    if (reachable.has(s.id)) continue;
    // Orphan / self-parent already reported; flag the rest as cycle members.
    const parent = s.parent?.parent;
    if (parent && byId.has(parent) && parent !== s.id) {
      push(
        "error",
        "UNREACHABLE",
        `Section "${s.id}" is not reachable from any root (part of a cycle or detached subtree).`,
        s.id,
      );
    }
  }

  return issues;
};

/** A quantity's number and unit ("0.1 S/cm2" → [0.1, "S/cm2"]). */
const splitQuantity = (q: string): [number, string] => {
  const match = /^\s*([-+0-9.eE]+)\s*(.*)$/.exec(q);
  return match ? [parseFloat(match[1]), match[2].trim()] : [NaN, ""];
};

/** The bounds' own problem, if any: an empty or inverted range, or a log range through zero. */
export const boundsProblem = (bounds: EditableBounds): string | null => {
  const [lower, lowerUnit] = splitQuantity(bounds.lower);
  const [upper, upperUnit] = splitQuantity(bounds.upper);
  if (Number.isNaN(lower) || Number.isNaN(upper)) return "bounds need a lower and an upper value";
  if (bounds.transform === BoundsTransform.Log && (lower <= 0 || upper <= 0)) return "LOG bounds must be positive";
  // Compared only in one unit: a mixed pair is the server's to judge.
  if (lowerUnit === upperUnit && lower >= upper) return "lower must be below upper";
  return null;
};

/** An ion's trainables: a reversal potential only when fixed, an internal one never when accumulated. */
const ionIssues = (ion: EditableIon, where: string, cellId?: string): ValidationIssue[] =>
  ion.trainables.flatMap((t) => {
    const name = `${where} ion ${ion.ion} trainable ${t.field.toLowerCase()}`;
    const issue = (code: string, message: string): ValidationIssue => ({
      level: "error",
      code,
      message: `${name}: ${message}`,
      cellId,
    });
    const value = {
      [IonField.ReversalPotential]: ion.reversalPotential,
      [IonField.InternalConcentration]: ion.internalConcentration,
      [IonField.ExternalConcentration]: ion.externalConcentration,
    }[t.field];
    const out: ValidationIssue[] = [];
    if (t.field === IonField.ReversalPotential && ion.style !== IonStyle.FixedReversal) {
      out.push(issue("TRAINABLE_ION_STYLE", "needs style FIXED_REVERSAL."));
    }
    if (t.field === IonField.InternalConcentration && ion.style === IonStyle.Accumulated) {
      out.push(issue("TRAINABLE_ION_STYLE", "under ACCUMULATED it is a state, not a value."));
    }
    if (value == null) out.push(issue("TRAINABLE_NO_VALUE", "needs a value."));
    const problem = boundsProblem(t.bounds);
    if (problem) out.push(issue("BAD_BOUNDS", `${problem}.`));
    return out;
  });

/** Mechanism references, trainables and input ports, as the server checks them. */
const validateBiophysics = (config: EditableModelConfig): ValidationIssue[] => {
  const issues: ValidationIssue[] = [];
  const pinned = new Set((config.mechanisms ?? []).map((pin) => pin.name));
  const unpinned = (mechanism: string, where: string, cellId?: string) =>
    issues.push({
      level: "error",
      code: "UNPINNED_MECHANISM",
      message: `${where} uses mechanism "${mechanism}", which the model does not pin.`,
      cellId,
    });

  for (const cell of config.cells) {
    for (const compartment of cell.biophysics.compartments) {
      const where = `Compartment "${compartment.id}"`;
      compartment.mechanisms.filter((m) => !pinned.has(m)).forEach((m) => unpinned(m, where, cell.id));
      for (const p of compartment.sectionParams) {
        const name = `${where} parameter ${p.mechanism}.${p.param}`;
        if (!pinned.has(p.mechanism)) unpinned(p.mechanism, name, cell.id);
        if (!p.trainable) continue;
        const fail = (code: string, message: string) =>
          issues.push({ level: "error", code, message: `${name}: ${message}`, cellId: cell.id });
        if (p.distribution.kind === DistributionKind.Expression) fail("TRAINABLE_EXPRESSION", "an expression cannot be trainable.");
        if (!p.bounds) fail("TRAINABLE_NO_BOUNDS", "a trainable parameter needs bounds.");
        else {
          const problem = boundsProblem(p.bounds);
          if (problem) fail("BAD_BOUNDS", `${problem}.`);
        }
      }
      issues.push(...compartment.ions.flatMap((ion) => ionIssues(ion, where, cell.id)));
    }
  }
  for (const p of config.mechanismParams ?? []) {
    const name = `Model parameter ${p.mechanism}.${p.param}`;
    if (!pinned.has(p.mechanism)) unpinned(p.mechanism, name);
    if (p.trainable) {
      const problem = p.bounds ? boundsProblem(p.bounds) : "a trainable parameter needs bounds";
      if (problem) issues.push({ level: "error", code: "BAD_BOUNDS", message: `${name}: ${problem}.` });
    }
  }
  issues.push(...(config.ions ?? []).flatMap((ion) => ionIssues(ion, "The model")));
  for (const t of config.trainables ?? []) {
    const name = `The model's trainable ${t.field.toLowerCase()}`;
    const fail = (code: string, message: string) => issues.push({ level: "error", code, message: `${name}: ${message}` });
    const value = { [ModelField.Ra]: config.ra, [ModelField.Cm]: config.cm, [ModelField.Temperature]: config.temperature, [ModelField.VInit]: config.vInit }[t.field];
    if (value == null) fail("TRAINABLE_NO_VALUE", "needs a value.");
    if (t.field === ModelField.Temperature && t.bounds.transform === BoundsTransform.Log) {
      fail("BAD_BOUNDS", "a temperature cannot have LOG bounds.");
    }
    const problem = boundsProblem(t.bounds);
    if (problem) fail("BAD_BOUNDS", `${problem}.`);
  }

  const portIds = new Set<string>();
  for (const port of config.inputs ?? []) {
    if (portIds.has(port.id)) {
      issues.push({ level: "error", code: "DUPLICATE_INPUT_ID", message: `Duplicate input port id "${port.id}".` });
    }
    portIds.add(port.id);
    const cell = config.cells.find((c) => c.id === port.cell);
    if (!cell || !cell.topology.sections.some((s) => s.id === port.location)) {
      issues.push({
        level: "error",
        code: "INPUT_NOT_ON_SECTION",
        message: `Input port "${port.id}" sits on "${port.cell}: ${port.location}", which is not a section of the model.`,
        cellId: port.cell,
        sectionId: port.location,
      });
    }
  }
  return issues;
};

/**
 * Validate the editor model for nonsensical structure before saving:
 * orphaned/disconnected branches, cycles, missing geometry, out-of-range
 * connection locations, duplicate ids, unknown compartments, and the
 * biophysics rules above.
 */
export const validateModelConfig = (config: EditableModelConfig): ValidationResult => {
  const issues: ValidationIssue[] = [];

  if (!config.cells || config.cells.length === 0) {
    issues.push({ level: "error", code: "NO_CELLS", message: "Model has no cells." });
  } else {
    const cellIds = new Set<string>();
    for (const cell of config.cells) {
      if (cellIds.has(cell.id)) {
        issues.push({
          level: "error",
          code: "DUPLICATE_CELL_ID",
          message: `Duplicate cell id "${cell.id}".`,
          cellId: cell.id,
        });
      }
      cellIds.add(cell.id);
      issues.push(...validateCell(cell));
    }
    issues.push(...validateBiophysics(config));
  }

  const errors = issues.filter(i => i.level === "error");
  const warnings = issues.filter(i => i.level === "warning");
  return { ok: errors.length === 0, errors, warnings };
};
