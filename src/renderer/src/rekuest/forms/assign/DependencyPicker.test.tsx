// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { afterEach, describe, expect, it, vi } from "vitest";

// A popover over cmdk needs a layout engine; under test is what the rows say and write, so both
// are flattened to what they contain.
vi.mock("@/core/ui/popover", () => ({
  Popover: ({ children, open, onOpenChange }: { children: ReactNode; open: boolean; onOpenChange: (open: boolean) => void }) => (
    <div data-open={open}>
      <button type="button" onClick={() => onOpenChange(!open)}>
        toggle list
      </button>
      {children}
    </div>
  ),
  PopoverTrigger: ({ children }: { children: ReactNode }) => <>{children}</>,
  PopoverContent: ({ children }: { children: ReactNode }) => <div data-testid="list">{children}</div>,
}));
vi.mock("@/core/ui/command", () => ({
  Command: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  CommandList: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  CommandGroup: ({ children, heading }: { children: ReactNode; heading?: string }) => (
    <section aria-label={heading}>
      {heading && <h3>{heading}</h3>}
      {children}
    </section>
  ),
  CommandSeparator: () => null,
  CommandInput: (props: { value: string; placeholder?: string; onValueChange: (value: string) => void }) => (
    <input aria-label="search" placeholder={props.placeholder} value={props.value} onChange={(event) => props.onValueChange(event.target.value)} />
  ),
  CommandItem: ({ children, onSelect, disabled, ...rest }: { children: ReactNode; onSelect: () => void; disabled?: boolean; "data-checked"?: boolean }) => (
    <button type="button" data-testid="row" data-checked={rest["data-checked"]} disabled={disabled} onClick={onSelect}>
      {children}
    </button>
  ),
}));
vi.mock("@/core/smart/display/StructureDisplay", () => ({
  StructureDisplay: ({ id }: { id: string }) => <span data-testid="avatar">{id}</span>,
}));
vi.mock("@/rekuest/human/DoItMyself", () => ({ DoItMyself: () => null }));

const fetchAgents = vi.fn();
const fetchLoosened = vi.fn();
vi.mock("../../api/graphql", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../api/graphql")>()),
  useAgentsForDependencyLazyQuery: () => [fetchAgents],
  useLoosenedAgentsLazyQuery: () => [fetchLoosened],
  useFittingActionsQuery: () => ({ data: undefined }),
}));

import { AgentKind } from "../../api/graphql";
import { DependencyPicker, type DependencyPickerProps } from "./DependencyPicker";
import type { ResolvedDependencyInput } from "@arkitektio/bsx/ports/dependencies/tree";

afterEach(() => {
  cleanup();
  fetchAgents.mockReset();
});

const app = { id: "a1", name: "Stardist", connected: true, kind: AgentKind.Websocket, app: { identifier: "live.stardist" }, release: { version: "1.2" }, user: { sub: "u1" }, thing: null };
const holder = { id: "t1", name: "Holder 3", connected: false, kind: AgentKind.Thing, app: { identifier: "things" }, release: { version: "0" }, user: { sub: "u2" }, thing: { id: "th1", label: "holder" } };
const person = { id: "p1", name: "Ada", connected: false, kind: AgentKind.Human, app: { identifier: "people" }, release: { version: "0" }, user: { sub: "u3" }, thing: null };

type Dependency = DependencyPickerProps["dependencies"][number];
const declared = (key: string, over: Partial<Dependency> = {}): Dependency => ({
  id: key,
  key,
  autoResolvable: false,
  optional: false,
  singular: true,
  ...over,
});

const mount = async (dependencies: Dependency[], agents: unknown[]) => {
  fetchAgents.mockResolvedValue({ data: { agents } });
  let read: () => ResolvedDependencyInput[] = () => [];
  const Harness = () => {
    const form = useForm<{ dependencies: ResolvedDependencyInput[] }>({ defaultValues: { dependencies: [] } });
    read = () => form.getValues("dependencies");
    return (
      <FormProvider {...form}>
        <DependencyPicker dependencies={dependencies} />
      </FormProvider>
    );
  };
  render(<Harness />);
  await act(async () => {
    fireEvent.click(screen.getByText("toggle list"));
  });
  return { read: () => read() };
};

describe("DependencyPicker", () => {
  it("lists apps, things and people apart, each saying what it is", async () => {
    await mount([declared("helper")], [app, holder, person]);
    expect(screen.getByRole("heading", { name: "Things" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Apps" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "People" })).toBeTruthy();
    expect(screen.getByText("live.stardist · 1.2")).toBeTruthy();
    expect(screen.getByText("thing · holder")).toBeTruthy();
    expect(screen.getByText("person: does it by hand")).toBeTruthy();
    // No offline note on a thing or a person: they are never "connected".
    expect(screen.queryByText(/offline/)).toBeNull();
  });

  it("asks for a thing by its design and pins the one picked", async () => {
    const { read } = await mount([declared("rack", { thing: { label: "holder", extent: [0.12, 0.08, 0.03] } })], [holder]);
    expect(screen.getByPlaceholderText("Search things…")).toBeTruthy();
    expect(screen.getByText(/a holder, 12 × 8 × 3 cm/)).toBeTruthy();
    fireEvent.click(screen.getByText("Holder 3"));
    expect(read()).toEqual([{ key: "rack", autoResolve: false, mappedAgents: [{ agent: "t1", key: "rack" }] }]);
  });

  it("names the dependency, not the dry run's kind, when nothing is there", async () => {
    await mount([declared("rack", { thing: { label: "holder" } })], []);
    expect(screen.getByText("No thing of this design is registered.")).toBeTruthy();
    expect(screen.queryByText(/Loosen/)).toBeNull();
  });

  it("loosens to other apps when the named one is not there", async () => {
    await mount([declared("helper", { appFilter: "live.cellpose" })], []);
    expect(screen.getByText("No live.cellpose is here.")).toBeTruthy();
    fetchLoosened.mockResolvedValue({ data: { agents: [app] } });
    await act(async () => {
      fireEvent.click(screen.getByText("Loosen: look in other apps"));
    });
    expect(fetchLoosened).toHaveBeenLastCalledWith({ variables: { mentions: "", dependency: "helper" } });
    expect(screen.getByText("Stardist")).toBeTruthy();
    expect(screen.getByText("Back to live.cellpose")).toBeTruthy();
  });
});
