import type { BlokCatalogImplementation } from "@arkitektio/bsx/runtime";
import { createBlokComponent } from "@arkitektio/bsx/renderer/runtime/index";

import { selectableSchema } from "./schema";
import { SelectableRender, selectableRow } from "./Selectable";

export const SelectableBlok = createBlokComponent(
  {
    name: "Selectable",
    acceptsChildren: true,
    placement: { context: "panel" },
    // Whatever its `value` is, or an object's id.
    bindKinds: { bind: { kind: null, nullable: true } },
    schema: selectableSchema,
  },
  SelectableRender,
);

/** The base catalog with a `TableRow` that a `Selectable` around it can select: no element may stand between a table and its rows. */
export const withSelectableRows = (implementation: BlokCatalogImplementation): BlokCatalogImplementation => ({
  ...implementation,
  components: implementation.components.map((component) =>
    component.name === "TableRow" ? { ...component, render: selectableRow(component.render) } : component,
  ),
});
