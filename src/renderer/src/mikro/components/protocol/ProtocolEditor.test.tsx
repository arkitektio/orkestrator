// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { PlateEditor } from "platejs/react";
import { createPlatePlugin } from "platejs/react";
import { describe, expect, it, vi } from "vitest";

Element.prototype.scrollIntoView = vi.fn();
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as never;

// The editor the page makes, to type into it.
const captured: { editor: PlateEditor | null } = { editor: null };
vi.mock("@/core/richtext/document/DocumentEditor", async () => {
  const actual = await vi.importActual<typeof import("@/core/richtext/document/DocumentEditor")>("@/core/richtext/document/DocumentEditor");
  return {
    ...actual,
    useDocumentEditor: (...args: Parameters<typeof actual.useDocumentEditor>) => {
      const editor = actual.useDocumentEditor(...args);
      captured.editor = editor;
      return editor;
    },
  };
});
// Pictures upload to the datalayer; none here.
vi.mock("../entity/ProtocolMedia", () => ({
  useProtocolImagePlugin: () => createPlatePlugin({ key: "no_pictures" }),
  protocolImageView: createPlatePlugin({ key: "no_pictures_view" }),
  ProtocolMediaProvider: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock("@/core/dialogs/registry", () => ({ useDialog: () => ({ openDialog: vi.fn(), closeDialog: vi.fn() }) }));
vi.mock("../../api/graphql", async () => {
  const actual = await vi.importActual<typeof import("../../api/graphql")>("../../api/graphql");
  return {
    ...actual,
    useCreateProtocolMutation: () => [vi.fn()],
    useUpdateProtocolMutation: () => [vi.fn()],
    useEnsureEntityKindMutation: () => [vi.fn(), { loading: false }],
    useRoleMentionOptionsQuery: () => ({ loading: false, data: { entityKinds: [], kindTags: [] } }),
    useKindsTaggedQuery: () => ({ data: undefined }),
  };
});

import { mentionedParameterKeys } from "./parameterMentions";
import { ProtocolEditor } from "./ProtocolEditor";
import { mentionedKeys } from "./roleMentions";

const typeInSteps = async (text: string) => {
  const editor = captured.editor!;
  editor.tf.select(editor.api.end([0])!);
  for (const char of text) await act(async () => editor.tf.insertText(char));
};

const pick = async (word: string) => {
  const input = await screen.findByRole("combobox");
  fireEvent.change(input, { target: { value: word } });
  await act(async () => fireEvent.keyDown(input, { key: "Enter" }));
};

const popover = async () => {
  await waitFor(() => expect(document.querySelector("[data-slot=popover-content]")).toBeTruthy());
  return within(document.querySelector("[data-slot=popover-content]") as HTMLElement);
};

describe("naming in the steps of a protocol being written", () => {
  it("makes a participant of a new @word, opens its chip, and a rename there follows into the text", async () => {
    render(<ProtocolEditor onSaved={vi.fn()} onCancel={vi.fn()} />);
    await typeInSteps("Inject the @");
    await pick("Virus");
    expect([...mentionedKeys(captured.editor!.children)]).toEqual(["virus"]);

    const called = (await popover()).getByDisplayValue("virus");
    fireEvent.change(called, { target: { value: "aav" } });
    await waitFor(() => expect([...mentionedKeys(captured.editor!.children)]).toEqual(["aav"]));
    // The same popover, the same input: it never closed while the chip caught up.
    expect((await popover()).getByDisplayValue("aav")).toBe(called);
    expect(document.contains(called)).toBe(true);

    // A name another participant has is not taken over: the mention stays on the last free one.
    fireEvent.change(called, { target: { value: "subject" } });
    await act(async () => {});
    expect([...mentionedKeys(captured.editor!.children)]).toEqual(["aav"]);
  });

  it("declares a value of a new #word and opens its chip", async () => {
    render(<ProtocolEditor onSaved={vi.fn()} onCancel={vi.fn()} />);
    await typeInSteps("Keep at #");
    await pick("temp");
    expect([...mentionedParameterKeys(captured.editor!.children)]).toEqual(["temp"]);

    const name = (await popover()).getByDisplayValue("temp");
    fireEvent.change(name, { target: { value: "temperature" } });
    await waitFor(() => expect([...mentionedParameterKeys(captured.editor!.children)]).toEqual(["temperature"]));
    expect(document.contains(name)).toBe(true);
  });

  it("leaves # at the start of a line to Markdown headings", async () => {
    render(<ProtocolEditor onSaved={vi.fn()} onCancel={vi.fn()} />);
    await typeInSteps("#");
    expect(screen.queryByRole("combobox")).toBeNull(); // typed keys stay in the text, not in a menu
    await typeInSteps("# ");
    expect((captured.editor!.children[0] as { type: string }).type).toBe("h2");
  });
});
