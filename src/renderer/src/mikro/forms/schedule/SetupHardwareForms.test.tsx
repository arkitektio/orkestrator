// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Dialog, DialogContent } from "@/core/ui/dialog";
import { PutInSetupForm, SetupPartsForm } from "./SetupHardwareForms";

const part = (id: string, label: string) => ({ id, key: id, app: "zen", kind: "LASER", label });
const api = vi.hoisted(() => ({
  setup: { id: "7", name: "Confocal", parts: [] as unknown[], revisions: [] },
  parts: [] as { id: string }[],
  setParts: vi.fn(async () => ({ data: {} })),
  putInstrument: vi.fn(async () => ({ data: {} })),
  create: vi.fn(async () => ({ data: { createSetup: { id: "9" } } })),
  fresh: vi.fn(),
}));

vi.mock("@/core/dialogs/registry", () => ({ useDialog: () => ({ closeDialog: vi.fn(), openDialog: vi.fn() }) }));
vi.mock("../../api/graphql", async (original) => ({
  ...(await original<object>()),
  useGetSetupQuery: () => ({ data: { setup: api.setup } }),
  useGetSetupLazyQuery: () => [api.fresh],
  useGetSetupsQuery: () => ({ data: { setups: [{ id: "7", name: "Confocal", category: "confocal" }] } }),
  useGetPartsQuery: ({ variables, skip }: { variables: { filters: { ids?: string[] } }; skip?: boolean }) =>
    skip ? {} : { data: { parts: variables.filters.ids ? api.parts.filter(({ id }) => variables.filters.ids!.includes(id)) : api.parts } },
  useGetInstrumentsQuery: ({ skip }: { skip?: boolean }) =>
    skip ? {} : { data: { instruments: [{ id: "3", ref: "sha256:abcdef012345", name: null, setup: { id: "7", name: "Confocal" }, elements: [], graph: { elements: [] } }] } },
  useSetSetupPartsMutation: () => [api.setParts],
  useSetInstrumentSetupMutation: () => [api.putInstrument],
  useCreateSetupMutation: () => [api.create],
}));

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as never;

const show = (form: React.ReactNode) =>
  render(
    <Dialog open>
      <DialogContent>{form}</DialogContent>
    </Dialog>,
  );
const click = (name: string | RegExp) => act(async () => fireEvent.click(screen.getByRole("button", { name })));

beforeEach(() => {
  api.parts = [part("1", "405 nm"), part("2", "561 nm")];
  api.setup.parts = [{ id: "s", part: part("1", "405 nm"), since: "2026-01-02T03:04:05.123456+00:00", until: null }];
  api.fresh.mockImplementation(async () => ({ data: { setup: api.setup } }));
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("a setup's parts", () => {
  it("adds one and sends the whole list, the others as they were", async () => {
    show(<SetupPartsForm setup="7" />);
    await click(/^561 nm/);
    await click("Save");
    expect(api.setParts).toHaveBeenCalledWith({
      variables: { input: { setup: "7", parts: [{ part: "1", since: "2026-01-02T03:04:05.123456+00:00", until: null }, { part: "2", since: null, until: null }] } },
    });
  });
});

describe("putting hardware in a setup", () => {
  it("puts a part onto the list the server has now", async () => {
    show(<PutInSetupForm parts={["2"]} />);
    await click(/^Confocal/);
    await click("Put in");
    expect(api.fresh).toHaveBeenCalledWith({ variables: { id: "7" } });
    expect(api.setParts).toHaveBeenCalledWith({
      variables: { input: { setup: "7", parts: [expect.objectContaining({ part: "1" }), { part: "2", since: null, until: null }] } },
    });
  });

  it("does not write the list when it could not be read", async () => {
    api.fresh.mockResolvedValue({ error: new Error("offline") });
    show(<PutInSetupForm parts={["2"]} />);
    await click(/^Confocal/);
    await click("Put in");
    expect(api.setParts).not.toHaveBeenCalled();
  });

  it("makes a new setup by the name typed, and moves an instrument there or takes it out", async () => {
    show(<PutInSetupForm instruments={["3"]} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Spinning disk" } });
    await click(/^New setup/);
    await click("Move");
    expect(api.create).toHaveBeenCalledWith({ variables: { input: { name: "Spinning disk" } } });
    expect(api.putInstrument).toHaveBeenCalledWith({ variables: { input: { instrument: "3", setup: "9" } } });
    await click("Take out of Confocal");
    expect(api.putInstrument).toHaveBeenLastCalledWith({ variables: { input: { instrument: "3", setup: null } } });
  });
});
