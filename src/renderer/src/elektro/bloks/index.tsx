import * as React from "react";
import * as z from "zod";

import { classNameSchema, markStructureSchema, sizeSchema } from "@arkitektio/bsx/catalogs";
import { createBlokComponent, type BlokComponentDefinition, type BlokRenderArgs } from "@arkitektio/bsx/renderer/runtime/index";

import { preloadable } from "@/core/util/preloadable";

/**
 * Elektro's viewers as blok components: a neuron model's morphology and an
 * experiment's traces, each opened from a structure reference.
 *
 *     <ElektroModel value={self.lab.model} height="24rem" />
 *     <ElektroExperiment value={self.lab.experiment} height="16rem" />
 *
 * The definitions import nothing of the renders: the catalog is exported
 * offline, where three.js and WebGPU cannot load.
 */

const SERVICE = "elektro";

const lazily =
  (Part: React.ComponentType<BlokRenderArgs>) =>
  (args: BlokRenderArgs): React.ReactElement => (
    <React.Suspense fallback={null}>
      <Part {...args} />
    </React.Suspense>
  );

const Parts = {
  ElektroModel: preloadable<BlokRenderArgs>(() => import("./ElektroModel").then((module) => ({ default: module.ElektroModelRender }))),
  ElektroExperiment: preloadable<BlokRenderArgs>(() =>
    import("./ElektroExperiment").then((module) => ({ default: module.ElektroExperimentRender })),
  ),
};

const reference = (identifier: string, what: string) =>
  markStructureSchema(z.object({ object: z.union([z.string(), z.number()]), __identifier: z.string() }), identifier)
    .nullish()
    .describe(`The ${what}, a structure reference: typically \`{self.state.${what}}\`.`);

export const elektroModelSchema = z
  .object({
    value: reference("@elektro/neuronmodel", "model"),
    height: sizeSchema.describe('CSS height of the viewer. Defaults to "24rem".'),
    className: classNameSchema,
  })
  .describe("A neuron model's morphology in 3D: its sections as tubes, coloured by compartment. Viewing only.");

export const ElektroModelBlok = createBlokComponent(
  { name: "ElektroModel", service: SERVICE, schema: elektroModelSchema },
  lazily(Parts.ElektroModel),
);

export const elektroExperimentSchema = z
  .object({
    value: reference("@elektro/experiment", "experiment"),
    height: sizeSchema.describe('CSS height of the timeline. Defaults to "16rem".'),
    className: classNameSchema,
  })
  .describe("An experiment's traces on a small read-only timeline, one row per layer.");

export const ElektroExperimentBlok = createBlokComponent(
  { name: "ElektroExperiment", service: SERVICE, schema: elektroExperimentSchema },
  lazily(Parts.ElektroExperiment),
);

export const ELEKTRO_BLOKS: readonly BlokComponentDefinition[] = [ElektroModelBlok, ElektroExperimentBlok];
