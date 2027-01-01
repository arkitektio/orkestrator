// @vitest-environment jsdom
import { cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { renderBlokDocument } from "@arkitektio/bsx/renderer/bloks/testing";
import { createBlokCatalog } from "@arkitektio/bsx/renderer/runtime/index";
import { defaultBlokCatalog } from "@/core/blok/catalog";

import { SelectableBlok } from "./index";

const catalog = createBlokCatalog("selectable-test", [...defaultBlokCatalog.components.values(), SelectableBlok]);
const text = (id: string, value: string) => ({ id, component: "Text", props: [{ key: "text", static_value: value }] });
const selectable = (id: string, value: unknown, child: unknown) => ({
  id,
  component: "Selectable",
  props: [{ key: "value", static_value: value }, { key: "bind", dynamic_value: { path: "form.picked" } }],
  children: [child],
});
const row = (label: number) => ({
  id: `row${label}`,
  component: "TableRow",
  children: [{ id: `cell${label}`, component: "TableCell", props: [{ key: "text", static_value: `cell ${label}` }] }],
});

afterEach(cleanup);

it("links what is bound to one local, a table's row being the selected element itself", () => {
  renderBlokDocument(catalog, [
    {
      id: "table",
      component: "Table",
      children: [{ id: "body", component: "TableBody", children: [selectable("s1", 1, row(1)), selectable("s2", 2, row(2))] }],
    },
    selectable("card", 2, text("t", "the second")),
  ]);
  const rowOf = (label: number) => screen.getByText(`cell ${label}`).closest("tr")!;
  expect(rowOf(1).parentElement?.tagName).toBe("TBODY");

  fireEvent.click(screen.getByText("the second"));
  expect([rowOf(1).dataset.state, rowOf(2).dataset.state]).toEqual([undefined, "selected"]);
  fireEvent.click(rowOf(1));
  expect([rowOf(1).dataset.state, rowOf(2).dataset.state]).toEqual(["selected", undefined]);
  fireEvent.click(rowOf(1));
  expect(rowOf(1).dataset.state).toBeUndefined();
});

it("leaves the clicks of a control inside it to the control", () => {
  renderBlokDocument(catalog, [
    selectable("card", 2, { id: "b", component: "Button", props: [{ key: "label", static_value: "Go" }] }),
  ]);
  const button = screen.getByRole("button", { name: "Go" });
  fireEvent.click(button);
  expect(button.closest("[data-state=selected]")).toBeNull();
});
