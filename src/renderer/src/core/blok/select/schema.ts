import * as z from "zod";

import { bindSchema, boolSchema, classNameSchema, typedAs } from "@arkitektio/bsx/catalogs";

/**
 * Selection, for whatever a blok shows: wrap a thing in a `Selectable` and a
 * click on it writes its value to a local. Things bound to the same local are
 * linked, with nothing said about either:
 *
 *     <Selectable value={row.label} bind={picked}><TableRow>…</TableRow></Selectable>
 *     <Selectable parts={true} bind={picked}><MikroLayer value={mask} /></Selectable>
 */
export const selectableSchema = z
  .object({
    value: typedAs(z.unknown(), { kind: null })
      .optional()
      .describe("What selecting this writes: any value, a structure reference included. It is drawn selected while the local holds it."),
    bind: bindSchema.describe("The local holding the selection, null while nothing is selected. Bind several to one local to link them."),
    parts: boolSchema.describe(
      "Select the single things inside instead of the whole: the objects of a MikroLayer, by their id. `value` is not read then. Defaults to false.",
    ),
    className: classNameSchema,
  })
  .describe(
    "Makes what is inside it selectable by a click, a second click clearing it. Around a TableRow it is the row itself that is selected; around anything else, a box.",
  );
