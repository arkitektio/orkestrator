import * as THREE from "three";
import type { RGBAColor } from "../../../api/scalars";
import { rgbaToCss } from "../../../lib/color";
import { IMPORTANCE_MUTED } from "../../../lib/heatmap";
import type { Morphology } from "./buildMorphology";

/**
 * What a section's colour means. `compartment` gives each compartment a colour
 * of the app's palette (`compartmentTokens`, so it follows the brand and the
 * theme); `model` uses the colours the model itself sets, falling back to the
 * depth hue for a compartment that sets none.
 */
export type ColorBy = "compartment" | "model" | "depth" | "importance" | "uniform";

export const COLOR_BY_OPTIONS: { value: ColorBy; label: string; title: string }[] = [
  { value: "compartment", label: "compartment", title: "A palette colour per compartment: the soma in the brand colour" },
  { value: "model", label: "model", title: "The colours the model sets for its compartments" },
  { value: "depth", label: "depth", title: "Hue by distance from the root, in sections" },
  { value: "importance", label: "importance", title: "Heatmap of each section's dominance score" },
  { value: "uniform", label: "uniform", title: "One colour for the whole morphology" },
];

/**
 * Hover and open-panel highlight: the section's own colour, moved this far
 * toward the theme's text colour, so a highlight stays in the palette.
 */
export const HIGHLIGHT_LIFT = 0.45;

/** Palette tokens compartments are drawn in, after the named ones. */
const CYCLE = ["spectrum-green", "spectrum-blue", "spectrum-yellow", "spectrum-red", "spectrum-violet", "spectrum-cyan", "spectrum-orange"] as const;

/** Every token a compartment may get, for `useThemeTokens`. */
export const COMPARTMENT_TOKENS = ["chart-3", ...CYCLE] as const;
export type CompartmentToken = (typeof COMPARTMENT_TOKENS)[number];

/** Conventional compartments keep the same colour in every model. */
const NAMED: [RegExp, CompartmentToken][] = [
  // The brand at mid lightness: `primary` is near black in light mode.
  [/soma/i, "chart-3"],
  [/axon|ais|hillock|node|myelin|initial/i, "spectrum-orange"],
  [/apic|tuft|oblique|trunk/i, "spectrum-violet"],
  [/dend|basal/i, "spectrum-cyan"],
];

/**
 * Compartment id → palette token: the soma in the brand colour (`chart-3`), axon orange,
 * apical violet, basal/dendrites cyan, anything else the next unused colour of
 * the cycle, in order of first appearance. Deterministic, so the 3D view, the
 * section card and the Info rail agree.
 */
export const compartmentTokens = (ids: readonly string[]): Map<string, CompartmentToken> => {
  const out = new Map<string, CompartmentToken>();
  const used = new Set<CompartmentToken>();
  const unique = [...new Set(ids)];
  for (const id of unique) {
    const named = NAMED.find(([pattern, token]) => pattern.test(id) && !used.has(token));
    if (named) {
      out.set(id, named[1]);
      used.add(named[1]);
    }
  }
  let next = 0;
  for (const id of unique) {
    if (out.has(id)) continue;
    const free = CYCLE.find((token) => !used.has(token));
    const token = free ?? CYCLE[next++ % CYCLE.length];
    out.set(id, token);
    used.add(token);
  }
  return out;
};

/** The ids of every compartment of a model, in order of first appearance. */
export const compartmentIds = (
  cells: readonly { biophysics: { compartments: readonly { id: string }[] } }[],
): string[] => cells.flatMap((cell) => cell.biophysics.compartments.map((c) => c.id));

/** A compartment's palette colour as CSS, for a DOM swatch beside the 3D view. */
export const compartmentSwatch = (token: CompartmentToken | undefined): string | undefined =>
  token ? `var(--color-${token})` : undefined;

/** Golden-angle hue by tree depth — neighbouring depths never look alike. */
export const depthColor = (depth: number): string =>
  `hsl(${(depth * 137.508) % 360}, 70%, 60%)`;

/** Compartment id → CSS colour, for the compartments that set one. */
export const compartmentColors = (
  cells: readonly { biophysics: { compartments: readonly { id: string; color?: RGBAColor | null }[] } }[],
): Map<string, string> => {
  const colors = new Map<string, string>();
  for (const cell of cells) {
    for (const compartment of cell.biophysics.compartments) {
      const css = rgbaToCss(compartment.color);
      if (css) colors.set(compartment.id, css);
    }
  }
  return colors;
};

export type ColouringInput = {
  colorBy: ColorBy;
  /** Compartment id → CSS colour for `compartment` (the palette, resolved). */
  compartments: ReadonlyMap<string, string>;
  /** Compartment id → the model's own colour, for `model`; `compartments` when omitted. */
  modelCompartments?: ReadonlyMap<string, string>;
  /** What an unscored section shows under `importance`; a dark grey when omitted. */
  muted?: string;
  /** sectionId → heatmap colour; sections without an entry are muted. */
  importance: ReadonlyMap<string, string> | null;
  uniform: string;
};

/** The CSS colour one section shows under `input`, before any highlight. */
export const sectionColor = (
  section: Morphology["sections"][number],
  input: ColouringInput,
): string => {
  switch (input.colorBy) {
    case "uniform":
      return input.uniform;
    case "depth":
      return depthColor(section.depth);
    case "importance":
      return input.importance?.get(section.id) ?? input.muted ?? IMPORTANCE_MUTED;
    case "model":
      return (input.modelCompartments ?? input.compartments).get(section.category ?? "") ?? depthColor(section.depth);
    case "compartment":
    default:
      return input.compartments.get(section.category ?? "") ?? depthColor(section.depth);
  }
};

/**
 * One rgb triple per section ordinal, in three's working (linear) colour
 * space — what `InstancedMesh.setColorAt` takes. The GPU writer fans these
 * out to the section's segments and joints.
 */
export const sectionColors = (morphology: Morphology, input: ColouringInput): Float32Array => {
  const out = new Float32Array(morphology.sections.length * 3);
  const color = new THREE.Color();
  const cache = new Map<string, [number, number, number]>();
  for (const section of morphology.sections) {
    const css = sectionColor(section, input);
    let rgb = cache.get(css);
    if (!rgb) {
      color.setStyle(css);
      rgb = [color.r, color.g, color.b];
      cache.set(css, rgb);
    }
    out.set(rgb, section.ordinal * 3);
  }
  return out;
};
