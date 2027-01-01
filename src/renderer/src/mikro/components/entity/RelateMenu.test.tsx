// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ partOf: null as object | null, place: vi.fn(() => Promise.resolve()), filters: null as unknown }));
vi.mock("../../api/graphql", async (original) => ({
  ...(await original<object>()),
  useEntityRelationsQuery: () => ({
    data: { entity: { id: "9", name: "AIS 9", kind: { id: "k", label: "AIS", behaviours: [], features: [] }, relations: [], parts: [{ id: "10" }], partOf: state.partOf } },
  }),
  useRelateTargetsQuery: ({ variables }: { variables: { filters: unknown } }) => {
    state.filters = variables.filters;
    return { data: { entities: [{ id: "7", name: "Neuron 7", kind: { id: "n", label: "Neuron" } }] } };
  },
  useCreateRelationMutation: () => [vi.fn(), {}],
  useSetPartOfMutation: () => [state.place, {}],
}));
vi.mock("./TimelessNote", () => ({ TimelessNote: () => null }));

import { RelateMenu } from "./RelateMenu";

vi.stubGlobal("ResizeObserver", class { observe = vi.fn(); unobserve = vi.fn(); disconnect = vi.fn(); });
Element.prototype.scrollIntoView = () => undefined;
afterEach(cleanup);

it("puts a structure that is part of nothing in what it is part of", () => {
  render(<RelateMenu entity="9" />);
  fireEvent.click(screen.getByRole("button", { name: "Relate" }));
  expect(state.filters).toMatchObject({ NOT: { ids: ["9", "10"] } });
  fireEvent.click(screen.getByText("Neuron 7"));
  expect(state.place).toHaveBeenCalledWith({ variables: { input: { entity: "9", partOf: "7" } } });
});

it("offers no other place to one that has its own", () => {
  state.partOf = { id: "1", name: "Slice 1" };
  expect(render(<RelateMenu entity="9" />).container.innerHTML).toBe("");
});
