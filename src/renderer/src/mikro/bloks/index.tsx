import * as React from "react";
import * as z from "zod";

import {
  actionProp,
  bindSchema,
  boolSchema,
  classNameSchema,
  sizeSchema,
  structureValueSchema,
  markStructureSchema,
  type SpecPort,
} from "@arkitektio/bsx/catalogs";
import { MOUNT_CLICK_EVENT, mountOnClickProp, outputSchema, transformSchema } from "@/core/blok/mount/schema";
import { createBlokComponent, markBindSchema, type BlokComponentDefinition, type BlokRenderArgs } from "@arkitektio/bsx/renderer/runtime/index";

import { preloadable } from "@/core/util/preloadable";

import { lazily } from "./lazily";
import { MIKRO_SERVICE, MIKRO_TABLE_BLOKS } from "./table";

/**
 * The mikro scene, as blok components an app's blok composes: a `MikroScene`
 * owns one scene, and the parts placed inside it share it (its viewport, its
 * layer list, its shapes, its probe readout), laid out beside the app's own
 * controls. What happens in the scene runs the app's actions, which read the
 * event as `event.<field>`:
 *
 *     <MikroScene value={args.scene} bind={form.selected}
 *       onAnnotation={self.segment(scene: args.scene, path: event.annotation, lens: event.lens) into run}>
 *       <MikroSceneViewport height="36rem" />
 *       <MikroSceneLayers />
 *     </MikroScene>
 *
 * These definitions import nothing of the scene: the catalog is exported
 * offline, where three.js and WebGPU cannot load. The renders are lazy
 * (`./MikroSceneParts`).
 */

const Parts = {
  MikroScene: preloadable<BlokRenderArgs>(() => import("./MikroSceneParts").then((module) => ({ default: module.MikroSceneRender }))),
  MikroSceneViewport: preloadable<BlokRenderArgs>(() =>
    import("./MikroSceneParts").then((module) => ({ default: module.MikroSceneViewportRender })),
  ),
  MikroSceneLayers: preloadable<BlokRenderArgs>(() =>
    import("./MikroSceneParts").then((module) => ({ default: module.MikroSceneLayersRender })),
  ),
  MikroSceneAnnotations: preloadable<BlokRenderArgs>(() =>
    import("./MikroSceneParts").then((module) => ({ default: module.MikroSceneAnnotationsRender })),
  ),
  MikroSceneProbe: preloadable<BlokRenderArgs>(() =>
    import("./MikroSceneParts").then((module) => ({ default: module.MikroSceneProbeRender })),
  ),
  MikroLayer: preloadable<BlokRenderArgs>(() => import("./MikroLayer").then((module) => ({ default: module.MikroLayerRender }))),
  MikroLayers: preloadable<BlokRenderArgs>(() => import("./MikroLayers").then((module) => ({ default: module.MikroLayersRender }))),
  MikroLayerName: preloadable<BlokRenderArgs>(() => import("./MikroLayers").then((module) => ({ default: module.MikroLayerNameRender }))),
  MikroLayerVisible: preloadable<BlokRenderArgs>(() =>
    import("./MikroLayers").then((module) => ({ default: module.MikroLayerVisibleRender })),
  ),
  MikroLayerContrast: preloadable<BlokRenderArgs>(() =>
    import("./MikroLayers").then((module) => ({ default: module.MikroLayerContrastRender })),
  ),
  MikroDrawTool: preloadable<BlokRenderArgs>(() => import("./MikroLayers").then((module) => ({ default: module.MikroDrawToolRender }))),
  MikroSceneMount: preloadable<BlokRenderArgs>(() =>
    import("./MikroSceneMount").then((module) => ({ default: module.MikroSceneMountRender })),
  ),
  MikroChartMount: preloadable<BlokRenderArgs>(() =>
    import("./MikroChartMount").then((module) => ({ default: module.MikroChartMountRender })),
  ),
};

const INSIDE = { downstreamOf: ["MikroScene"] } as const;

/** The ports of what the scene hands its callbacks and binds. */
const ANNOTATION: SpecPort = { kind: "STRUCTURE", identifier: "@mikro/annotation" };
const LENS: SpecPort = { kind: "STRUCTURE", identifier: "*" };
const listOf = (item: SpecPort): SpecPort => ({ kind: "LIST", children: [{ key: "...", ...item }] });
const LAYERS = listOf({
  kind: "MODEL",
  children: [
    { key: "layer", kind: "STRING" },
    { key: "kind", kind: "STRING" },
    { key: "lens", ...LENS, nullable: true },
  ],
});
const DESCRIPTORS: SpecPort = {
  kind: "DICT",
  nullable: true,
  children: [{ key: "...", kind: "UNION", children: ["STRING", "FLOAT", "BOOL"].map((kind, index) => ({ key: String(index), kind })) }],
};

/** What a drawn shape is told as, by the scene and by a drawing tool in it. */
const DRAWN = [
  { key: "annotation", port: ANNOTATION, description: "The drawn shape, as a structure reference." },
  { key: "kind", port: { kind: "STRING" }, description: "The kind of shape." },
  { key: "lens", port: { ...LENS, nullable: true }, description: "The lens under the probe, or null." },
  { key: "descriptors", port: DESCRIPTORS, description: "The shape's descriptors, or null." },
] satisfies readonly { key: string; port: SpecPort; description: string }[];

export const mikroSceneSchema = z
  .object({
    value: structureValueSchema.describe("The scene, a structure reference: typically `{args.scene}`."),
    bind: markBindSchema(bindSchema.describe(
      'Where the selection is written: {"annotation", "lens"} (structure references), or null when nothing is selected.',
    )),
    bindWorld: markBindSchema(bindSchema.describe(
      'Where the scene\'s world coordinate system is written, a structure reference ({"object", "__identifier": "@mikro/coordinatesystem"}), once the scene has loaded. What a picker of what this scene can show asks the server with: `lenses(filters: {placeableIn: {space: $world}})`, `$world` read from this path.',
    )),
    live: boolSchema.describe(
      "Follow the scene as others change it, an action writing a layer included. Defaults to true.",
    ),
    className: classNameSchema,
    onAnnotation: actionProp(
      'Runs when a shape is drawn. event.annotation, event.kind, event.lens and event.descriptors: the shape and the lens under the probe as structure references (lens null when none was under it).',
    ),
    onSelect: actionProp(
      'Runs when the user changes the selection (the selection a draw makes is reported as onAnnotation, not here). event.annotation, event.annotations and event.lens.',
    ),
    onPick: actionProp(
      'Runs on a deliberate click that reads a voxel (probe mode, not a vertex being placed). event.layer, event.world, event.voxel and event.lens.',
    ),
    onLayersChange: actionProp(
      'Runs when a layer comes, goes or draws another lens. event.layers and event.added; an action here that writes layers is told again, `added` names the new ones.',
    ),
  })
  .describe(
    "One mikro scene and its stores, shared by the MikroScene parts inside it. One per blok is the supported case: a second scene's viewport also hears the window's keyboard.",
  );

export const MikroSceneBlok = createBlokComponent(
  {
    name: "MikroScene",
    service: MIKRO_SERVICE,
    acceptsChildren: true,
    placement: { notDownstreamOf: ["MikroScene"] },
    // Each shape drawn is its own request, also while an earlier one is worked on.
    repeats: ["onAnnotation"],
    // What each callback hands its action (`event.<field>`), as the spec publishes it.
    events: {
      onAnnotation: DRAWN,
      onLayersChange: [
        { key: "layers", port: LAYERS, description: "The layers now drawn." },
        { key: "added", port: listOf({ kind: "STRING" }), description: "The ids of the layers that are new." },
      ],
      onPick: [
        { key: "layer", port: { kind: "STRING" }, description: "The layer read." },
        { key: "world", port: { ...listOf({ kind: "FLOAT" }), nullable: true }, description: "The world point, or null." },
        { key: "voxel", port: listOf({ kind: "INT" }), description: "The voxel read." },
        { key: "lens", port: { ...LENS, nullable: true }, description: "The lens, or null." },
      ],
      onSelect: [
        { key: "annotation", port: { ...ANNOTATION, nullable: true }, description: "The first selected annotation, or null when nothing is selected." },
        { key: "annotations", port: listOf(ANNOTATION), description: "Every selected annotation." },
        { key: "lens", port: { ...LENS, nullable: true }, description: "The lens under the probe, or null." },
      ],
    },
    bindKinds: {
      bind: {
        kind: "MODEL",
        nullable: true,
        children: [
          { key: "annotation", ...ANNOTATION, nullable: true },
          { key: "lens", ...LENS, nullable: true },
        ],
      },
      bindWorld: { kind: "STRUCTURE", identifier: "@mikro/coordinatesystem" },
    },
    schema: mikroSceneSchema,
  },
  lazily(Parts.MikroScene),
);

export const mikroSceneViewportSchema = z
  .object({
    height: sizeSchema.describe('CSS height of the viewport. Defaults to "32rem".'),
    minHeight: sizeSchema.describe("CSS minimum height of the viewport."),
    sliders: boolSchema.describe("Show the Z and dimension sliders. Defaults to true."),
    cards: boolSchema.describe(
      "Open a shape's action card on a click or a draw. Defaults to false here: the blok decides what a shape does.",
    ),
    className: classNameSchema,
  })
  .describe("The scene's interactive view: draw, probe, navigate. Placed inside a MikroScene.");

export const MikroSceneViewportBlok = createBlokComponent(
  {
    name: "MikroSceneViewport",
    service: MIKRO_SERVICE,
    placement: INSIDE,
    schema: mikroSceneViewportSchema,
  },
  lazily(Parts.MikroSceneViewport),
);

export const mikroScenePanelSchema = z.object({
  height: sizeSchema.describe("CSS height of the panel."),
  className: classNameSchema,
});

const panel = (name: string, description: string, Part: React.ComponentType<BlokRenderArgs>) =>
  createBlokComponent(
    {
      name,
      service: MIKRO_SERVICE,
      placement: INSIDE,
      schema: mikroScenePanelSchema.describe(description),
    },
    lazily(Part),
  );

export const MikroSceneLayersBlok = panel(
  "MikroSceneLayers",
  "The scene's layers, as the scene page's Layers tab lists them. Placed inside a MikroScene.",
  Parts.MikroSceneLayers,
);
export const MikroSceneAnnotationsBlok = panel(
  "MikroSceneAnnotations",
  "The scene's annotation layers, each card with its shapes and the selection in it. Placed inside a MikroScene.",
  Parts.MikroSceneAnnotations,
);
export const MikroSceneProbeBlok = panel(
  "MikroSceneProbe",
  "What the probe reads under the cursor. Placed inside a MikroScene.",
  Parts.MikroSceneProbe,
);

export const mikroLayerSchema = z
  .object({
    value: structureValueSchema.describe(
      "What to draw: an array lens (an image or a mask) or a mesh lens, a structure reference, typically what an action returned (`{run.returns.mask}`). Nothing is drawn while it is empty.",
    ),
    visible: boolSchema.describe("Whether it is drawn. Left out, it is as the scene has it."),
    opacity: z
      .number()
      .min(0)
      .max(1)
      .optional()
      .describe("How opaque a mask or a surface is, from 0 to 1. An image has none: its strength is its contrast."),
  })
  .describe(
    "A layer the blok adds to the MikroScene around it: drawn while the blok shows it, saved nowhere. A lens the scene already draws is not drawn twice; `visible` and `opacity` then hold that layer's, here only. Inside a `Selectable parts` the objects of a mask or a surface are selected by their id.",
  );

export const MikroLayerBlok = createBlokComponent(
  {
    name: "MikroLayer",
    service: MIKRO_SERVICE,
    placement: INSIDE,
    schema: mikroLayerSchema,
  },
  lazily(Parts.MikroLayer),
);

export const MikroLayersBlok = createBlokComponent(
  {
    name: "MikroLayers",
    service: MIKRO_SERVICE,
    acceptsChildren: true,
    placement: INSIDE,
    schema: z
      .object({})
      .describe(
        "Renders its children once per image, mask or surface saved in the MikroScene around it: a row the blok lays out from MikroLayerName, MikroLayerVisible and MikroLayerContrast. It draws nothing itself. Shapes are listed by MikroSceneAnnotations, and a layer the blok adds has its own `visible` and `opacity`.",
      ),
  },
  lazily(Parts.MikroLayers),
);

export const mikroLayerPartSchema = z.object({ className: classNameSchema });

const layerPart = (name: string, description: string, Part: React.ComponentType<BlokRenderArgs>) =>
  createBlokComponent(
    { name, service: MIKRO_SERVICE, placement: { downstreamOf: ["MikroLayers"] }, schema: mikroLayerPartSchema.describe(description) },
    lazily(Part),
  );

export const MikroLayerNameBlok = layerPart("MikroLayerName", "The layer's name. Placed inside a MikroLayers.", Parts.MikroLayerName);
export const MikroLayerVisibleBlok = layerPart(
  "MikroLayerVisible",
  "A button that shows or hides the layer, here only: nothing is saved. Placed inside a MikroLayers.",
  Parts.MikroLayerVisible,
);
export const MikroLayerContrastBlok = layerPart(
  "MikroLayerContrast",
  "A slider over the values the layer draws from dark to bright, here only: nothing is saved. Empty for a mask or a surface, which have none. Placed inside a MikroLayers.",
  Parts.MikroLayerContrast,
);

export const mikroDrawToolSchema = z
  .object({
    kind: z
      .enum(["RECTANGLE", "ELLIPSE", "POINT", "LINE", "POLYGON", "PATH", "SPHERE", "CUBE"])
      .describe("The shape it draws. A sphere and a cube are drawn in 3D only."),
    active: boolSchema.describe("Whether it is the tool in the user's hand. Defaults to true."),
    onDraw: actionProp(
      "Runs when a shape is drawn with this tool. event.annotation, event.kind, event.lens and event.descriptors, as the scene's onAnnotation, which runs too if the blok declares it.",
    ),
  })
  .describe(
    "Puts a drawing tool in the user's hand while it is active, in the MikroScene around it; what they held before comes back after. It draws no button: the blok's own controls switch `active`. The shape is saved in the scene like any other.",
  );

export const MikroDrawToolBlok = createBlokComponent(
  {
    name: "MikroDrawTool",
    service: MIKRO_SERVICE,
    placement: INSIDE,
    repeats: ["onDraw"],
    events: { onDraw: DRAWN },
    schema: mikroDrawToolSchema,
  },
  lazily(Parts.MikroDrawTool),
);

export const mikroSceneMountSchema = z
  .object({
    value: markStructureSchema(
      z.object({ object: z.union([z.string(), z.number()]), __identifier: z.string() }),
      "@mikro/scene",
    )
      .nullish()
      .describe("The scene, a structure reference: typically `{args.scene}`."),
    transform: transformSchema,
    output: outputSchema,
    live: boolSchema.describe("Follow the scene as others change it. Defaults to true."),
    onClick: mountOnClickProp,
  })
  .describe(
    "A mikro scene's 3D layers in a Scene, placed by its world's axes and reference and moved by mikro-style transform steps. Viewing only, but a click on it reports where (onClick); one per Scene.",
  );

export const MikroSceneMountBlok = createBlokComponent(
  {
    name: "MikroSceneMount",
    service: MIKRO_SERVICE,
    placement: { context: "scene", downstreamOf: ["Scene", "Space"] },
    schema: mikroSceneMountSchema,
    events: { onClick: MOUNT_CLICK_EVENT },
  },
  lazily(Parts.MikroSceneMount),
);

export const mikroChartMountSchema = z
  .object({
    value: markStructureSchema(
      z.object({ object: z.union([z.string(), z.number()]), __identifier: z.string() }),
      "@mikro/chart",
    )
      .nullish()
      .describe("The chart, a structure reference: typically `{args.chart}`."),
    transform: transformSchema,
    output: outputSchema,
  })
  .describe(
    "A mikro chart's lines in a Plot: its axis converted into the plot's (and moved by mikro-style transform steps), its rows in one row of the plot.",
  );

export const MikroChartMountBlok = createBlokComponent(
  {
    name: "MikroChartMount",
    service: MIKRO_SERVICE,
    placement: { downstreamOf: ["Plot"] },
    schema: mikroChartMountSchema,
  },
  lazily(Parts.MikroChartMount),
);

export const MIKRO_BLOKS: readonly BlokComponentDefinition[] = [
  MikroSceneBlok,
  MikroSceneViewportBlok,
  MikroSceneLayersBlok,
  MikroSceneAnnotationsBlok,
  MikroSceneProbeBlok,
  MikroLayerBlok,
  MikroLayersBlok,
  MikroLayerNameBlok,
  MikroLayerVisibleBlok,
  MikroLayerContrastBlok,
  MikroDrawToolBlok,
  MikroChartMountBlok,
  MikroSceneMountBlok,
  ...MIKRO_TABLE_BLOKS,
];
