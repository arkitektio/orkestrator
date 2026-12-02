import * as z from "zod";
import { actionProp, type SpecPort } from "@arkitektio/bsx/catalogs";

/**
 * The props every mount shares, typed so the catalog publishes their ports: mikro's
 * transformation steps (`steps.ts`) and the output axes. zod only: the catalog is exported
 * offline. Axis lists take both spellings, camel (a blok) and snake (a Python model's dump).
 */

const numbers = z.array(z.number());
const names = z.array(z.string());
const axes = {
  inputAxes: names.optional(),
  outputAxes: names.optional(),
  input_axes: names.optional(),
  output_axes: names.optional(),
};

const part = z.object({
  kind: z.enum(["IDENTITY", "SCALE", "TRANSLATION", "AFFINE", "ROTATION", "MAP_AXIS"]),
  ...axes,
  scale: numbers.optional(),
  translation: numbers.optional(),
  affine: z.array(numbers).optional(),
});

const single = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("IDENTITY") }),
  z.object({ kind: z.literal("SCALE"), scale: numbers }),
  z.object({ kind: z.literal("TRANSLATION"), translation: numbers }),
  z.object({ kind: z.enum(["AFFINE", "ROTATION"]), affine: z.array(numbers) }),
  z.object({ kind: z.literal("MAP_AXIS"), ...axes }),
  z.object({ kind: z.literal("BY_DIMENSION"), parts: z.array(part) }),
]);

const step = z.union([single, z.object({ kind: z.literal("SEQUENCE"), steps: z.array(single) })]);

export const transformSchema = z
  .union([step, z.array(step)])
  .optional()
  .describe(
    "How it is placed, as mikro writes a transformation: one step or a list of them, from the mount's own axes onto the output axes. " +
      "SCALE / TRANSLATION take one number per axis, in order; AFFINE / ROTATION rows of N+1; MAP_AXIS inputAxes onto outputAxes; " +
      'BY_DIMENSION parts on their own axes. E.g. [{"kind": "TRANSLATION", "translation": [120, 40]}]. The identity when absent.',
  );

const axis = z.object({
  name: z.string(),
  type: z.string().optional(),
  unit: z.string().nullable().optional(),
});

export const outputSchema = z
  .array(z.union([z.string(), axis]))
  .optional()
  .describe(
    'The axes the transform lands on, as {"name", "type", "unit"} or bare names. Left out, the steps\' own outputs in the units of the input axes of their names.',
  );

/**
 * A mount's click: anywhere on its plane, empty stage included, a drag of the view excluded.
 * The values come back through the mount's own placement, so they are in the frame's axes
 * and unit whichever way the view shows them.
 */
export const mountOnClickProp = actionProp(
  "Runs on a click (not a drag of the view) anywhere on the mount's plane, empty stage included. " +
    "event.<axis> for each SPACE axis of the mount's own space, by name (event.x and event.y for a (y, x) space), " +
    "in that space's unit (event.unit), already back through `transform`: event.x is the x to move to, whichever way the view shows it. " +
    "event.point: [x, y, z] in the stage's meters.",
);

const FLOAT_OR_NULL: SpecPort = { kind: "FLOAT", nullable: true };

/** The fields `mountOnClickProp` hands its action, for a catalog's `events`. */
export const MOUNT_CLICK_EVENT = [
  { key: "x", port: FLOAT_OR_NULL, description: "The click on the axis named x, in event.unit (present when the space has one)." },
  { key: "y", port: FLOAT_OR_NULL, description: "The click on the axis named y, in event.unit (present when the space has one)." },
  { key: "z", port: FLOAT_OR_NULL, description: "The click on the axis named z, in event.unit (present when the space has one)." },
  { key: "unit", port: { kind: "STRING", nullable: true }, description: "The space's length unit." },
  {
    key: "point",
    port: { kind: "LIST", children: [{ key: "...", kind: "FLOAT" }] } as SpecPort,
    description: "Where it was in the stage, [x, y, z] in meters (Y up).",
  },
];
