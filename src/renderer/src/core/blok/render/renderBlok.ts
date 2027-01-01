import { parseBsxSafe } from "@arkitektio/bsx/bsx/parse";
import { blokHeader } from "@arkitektio/bsx/bsx/declared";
import { demoModel, treeQueries, treeSubscriptions } from "@arkitektio/bsx/renderer/declarations";
import { normalizeBlokComponentTree, preflightBlokDocument } from "@arkitektio/bsx/renderer/runtime/index";
import { defaultBlokCatalog } from "@/core/blok/catalog";

/**
 * Drawing a blok to look at it: a BSX draft in, a picture and what is visibly
 * wrong with it out. For whoever writes a blok without eyes on the app: an
 * assistant through this app's agent (`render_blok`) or its MCP server.
 *
 * Drawn out of sight, against sample values, and running none of its actions.
 * Here is the request; the drawing is done by the one host that has a blok's
 * scene and asset providers (`provideBlokRenderer`, rekuest's `BlokRenderHost`).
 */

export type BlokRenderRequest = {
  source: string;
  /** The width the blok is given, in CSS pixels. */
  width?: number | null;
  /** Sample values as JSON: `{deps, args, task, queries, subscriptions}`. */
  demo?: string | null;
};

export type BlokRendering = {
  /** A PNG. */
  picture: Blob;
  /** The drawing's size in CSS pixels; the picture may hold more pixels. */
  width: number;
  height: number;
  /** What is wrong with it, a sentence each; empty when nothing was found. */
  problems: string[];
};

/** A draft ready to be drawn. */
export type BlokDrawing = {
  roots: unknown[];
  state: Record<string, unknown>;
  width: number;
  /** A fixed height, for what fills its surface (a scene, a logo); else the blok's own. */
  height: number | null;
  /** The ids of parts the check already refused: drawn as errors, and said already. */
  refused: ReadonlySet<string>;
};

/** A draft that cannot be drawn at all. Its message is written for whoever sent it. */
export class BlokRenderRefusal extends Error {}

export type BlokRenderer = (drawing: BlokDrawing) => Promise<BlokRendering>;

export const DEFAULT_WIDTH = 640;
const MIN_WIDTH = 160;
const MAX_WIDTH = 1600;

let renderer: BlokRenderer | null = null;

/** Draws every request from now on; the returned function stops that. */
export const provideBlokRenderer = (render: BlokRenderer): (() => void) => {
  renderer = render;
  return () => {
    if (renderer === render) renderer = null;
  };
};

/** The width a blok asked for at `width` is drawn at. */
export const drawnWidth = (width: number | null | undefined): number =>
  Math.round(Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, width ?? DEFAULT_WIDTH)));

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const readDemo = (demo: string | null | undefined): Record<string, unknown> => {
  if (!demo?.trim()) return {};
  let value: unknown;
  try {
    value = JSON.parse(demo);
  } catch (error) {
    throw new BlokRenderRefusal(`demo is not JSON: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (!isRecord(value)) throw new BlokRenderRefusal('demo must be a JSON object such as {"args": {"factor": 1.2}}.');
  return value;
};

/** `request` parsed and checked: what to draw, and what is already known to be wrong with it. */
export const prepareDrawing = (request: BlokRenderRequest): { drawing: BlokDrawing; problems: string[] } => {
  const parsed = parseBsxSafe(request.source);
  if (!parsed.ok) throw new BlokRenderRefusal(`This is not BSX that can be drawn: ${parsed.error.message}`);
  const demo = readDemo(request.demo);

  const roots = normalizeBlokComponentTree([parsed.tree]).roots;
  const preflight = preflightBlokDocument(roots, defaultBlokCatalog);
  const problems = preflight.errors.map((error) => (error.componentId ? `${error.componentId}: ${error.message}` : error.message));

  // A read nobody answered shows as null, which looks like a broken blok.
  const unanswered = (kind: "queries" | "subscriptions", keys: string[]) => {
    const answers = isRecord(demo[kind]) ? demo[kind] : {};
    return keys
      .filter((key) => !(key in answers))
      .map((key) => `"${key}" was drawn empty: demo.${kind}.${key} has no sample value.`);
  };
  problems.push(
    ...unanswered("queries", treeQueries(roots).map((query) => query.key)),
    ...unanswered("subscriptions", treeSubscriptions(roots).map((subscription) => subscription.key)),
  );

  const width = drawnWidth(request.width);
  const context = blokHeader(parsed.tree)?.context;
  const height = context === "LOGO" ? width : context === "SCENE" ? Math.round((width * 5) / 8) : null;
  return { drawing: { roots, state: demoModel(roots, { demo }), width, height, refused: new Set(preflight.invalidNodes.keys()) }, problems };
};

/** Draws `request`. Throws a `BlokRenderRefusal` when there is nothing to draw, or nobody to draw it. */
export const renderBlok = async (request: BlokRenderRequest): Promise<BlokRendering> => {
  const { drawing, problems } = prepareDrawing(request);
  if (!renderer) throw new BlokRenderRefusal("Orkestrator cannot draw bloks right now: it is not connected to rekuest.");
  const rendering = await renderer(drawing);
  return { ...rendering, problems: [...problems, ...rendering.problems] };
};

/** What was found, as a model reads it. */
export const describeProblems = (problems: readonly string[]): string =>
  problems.length === 0 ? "No visible faults were measured." : `Found:\n${problems.map((problem) => `- ${problem}`).join("\n")}`;
