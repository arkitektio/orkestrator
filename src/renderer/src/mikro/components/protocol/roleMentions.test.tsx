// @vitest-environment jsdom
import { MemoryRouter } from "react-router-dom";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { createPlateEditor } from "platejs/react";
import type { Value } from "platejs";
import { describe, expect, it, vi } from "vitest";

Element.prototype.scrollIntoView = vi.fn();

// The menu's kind and tag search is a mikro query; here it finds a kind and a tag for any word.
vi.mock("../../api/graphql", async () => {
  const actual = await vi.importActual<typeof import("../../api/graphql")>("../../api/graphql");
  const { KindCategory } = actual;
  return {
    ...actual,
    useRoleMentionOptionsQuery: () => ({
      loading: false,
      data: {
        entityKinds: [{ id: "k1", key: "AntiNeuN", label: "anti-NeuN", category: KindCategory.Reagent, tags: ["antibody"], description: null }],
        kindTags: [{ tag: "antibody", kinds: 3 }],
      },
    }),
    useKindsTaggedQuery: () => ({ data: { entityKinds: [{ id: "k2", key: "AntiGFP", label: "anti-GFP" }] } }),
  };
});

import { DocumentEditor, DocumentView } from "@/core/richtext/document/DocumentEditor";
import { documentPlugins } from "@/core/richtext/document/kit";
import { KindCategory, RoleDirection } from "../../api/graphql";
import { ParameterType } from "../../api/graphql";
import {
  mentionedFromDeclarations,
  mentionedFromParameters,
  mentionedParameterKeys,
  ParameterMentionPlugin,
  ParameterMentionProvider,
  ParameterTriggerPlugin,
} from "./parameterMentions";
import { blankRole } from "./protocolForm";
import {
  mentionedFromProtocol,
  mentionedFromRows,
  mentionedKeys,
  type ParticipantDraft,
  RoleMentionPlugin,
  RoleMentionProvider,
  RoleTriggerPlugin,
  renameMentions,
} from "./roleMentions";

const mouse = blankRole({ key: "mouse", kinds: [{ id: "m", key: "Mouse", label: "Mouse" }] });
const chip = (role: string) => ({ type: "role", role, children: [{ text: "" }] });
const line = (...children: object[]) => ({ type: "p", children: [{ text: "" }, ...children, { text: "" }] });
const editorWith = (value: Value) =>
  createPlateEditor({ plugins: documentPlugins({ plugins: [RoleMentionPlugin, RoleTriggerPlugin, ParameterMentionPlugin, ParameterTriggerPlugin] }), value });

/** Type `trigger` then `word` at the end of the first line. */
const typeAfter = async (editor: ReturnType<typeof editorWith>, trigger: string, word: string) => {
  editor.tf.select(editor.api.end([0])!);
  await act(async () => editor.tf.insertText(trigger));
  const input = await screen.findByRole("combobox");
  fireEvent.change(input, { target: { value: word } });
  return input;
};

describe("participants named in the steps", () => {
  it("finds every mention, inside columns too, and follows a rename", () => {
    const editor = editorWith([line(chip("mouse")), { type: "column_group", children: [{ type: "column", children: [line(chip("virus"))] }] } as never]);
    expect([...mentionedKeys(editor.children)].sort()).toEqual(["mouse", "virus"]);
    renameMentions(editor as never, "mouse", "subject");
    expect([...mentionedKeys(editor.children)].sort()).toEqual(["subject", "virus"]);
  });

  it("names a participant with @, from the protocol's own", async () => {
    const editor = editorWith([{ type: "p", children: [{ text: "Take the " }] }]);
    render(
      <RoleMentionProvider value={{ items: mentionedFromRows([mouse]), add: vi.fn() }}>
        <DocumentEditor editor={editor as never} />
      </RoleMentionProvider>,
    );
    const input = await typeAfter(editor, "@", "mou");
    expect(screen.getByText("@mou goes through")).toBeTruthy(); // a new one is offered too, after the one there
    expect(screen.getByText("@mou goes in")).toBeTruthy();
    expect(screen.getByText("@mou comes out")).toBeTruthy();
    expect(screen.getByText("Through · done to")).toBeTruthy(); // the one there, under how it takes part
    await act(async () => fireEvent.keyDown(input, { key: "Enter" }));
    expect([...mentionedKeys(editor.children)]).toEqual(["mouse"]);
    expect(JSON.stringify(editor.children)).not.toContain("role_input");
  });

  it("makes a participant of a new word, and opens its chip to say what it takes", async () => {
    const editor = editorWith([{ type: "p", children: [{ text: "Inject the " }] }]);
    const opening = { current: null as string | null };
    const items = new Map();
    const add = vi.fn((draft: ParticipantDraft) => {
      items.set("virus", { key: "virus", sentence: "one of anything", icon: () => null });
      opening.current = "virus";
      return "virus";
    });
    render(
      <RoleMentionProvider value={{ items, add, Edit: ({ itemKey }) => <div>editing {itemKey}</div>, opening }}>
        <DocumentEditor editor={editor as never} />
      </RoleMentionProvider>,
    );
    const input = await typeAfter(editor, "@", "Virus");
    await act(async () => fireEvent.keyDown(input, { key: "Enter" }));
    expect(add.mock.calls[0]![0]).toEqual({ key: "Virus", direction: RoleDirection.Through });
    expect([...mentionedKeys(editor.children)]).toEqual(["virus"]);
    expect(await screen.findByText("editing virus")).toBeTruthy();
    expect(opening.current).toBeNull();
  });

  it("offers kinds, a tag and the kinds filed under it, and names the participant made of one", async () => {
    const editor = editorWith([{ type: "p", children: [{ text: "Add " }] }]);
    const add = vi.fn((_draft: ParticipantDraft) => "antibody");
    render(
      <RoleMentionProvider value={{ items: new Map(), add }}>
        <DocumentEditor editor={editor as never} />
      </RoleMentionProvider>,
    );
    await typeAfter(editor, "@", "antib");
    expect(await screen.findByText("Any antibody")).toBeTruthy();
    expect(screen.getByText("anti-NeuN")).toBeTruthy();
    expect(screen.getByText("anti-GFP")).toBeTruthy(); // filed under the tag, though its name does not match
    expect(screen.getByText("@antib goes in")).toBeTruthy();

    await act(async () => fireEvent.click(screen.getByText("Any antibody")));
    expect(add.mock.calls[0]![0]).toEqual({ tags: ["antibody"] });
    expect([...mentionedKeys(editor.children)]).toEqual(["antibody"]);
  });

  it("names a value noted at each event with #, or declares one", async () => {
    const editor = editorWith([{ type: "p", children: [{ text: "Keep it at " }] }]);
    const add = vi.fn((typed: string) => typed);
    render(
      <ParameterMentionProvider value={{ items: mentionedFromDeclarations([{ key: "duration", type: ParameterType.Float, unit: "min", choices: "" }]), add }}>
        <DocumentEditor editor={editor as never} />
      </ParameterMentionProvider>,
    );
    const input = await typeAfter(editor, "#", "temperature");
    expect(screen.queryByText("#duration")).toBeNull();
    await act(async () => fireEvent.keyDown(input, { key: "Enter" }));
    expect(add).toHaveBeenCalledWith("temperature");
    expect([...mentionedParameterKeys(editor.children)]).toEqual(["temperature"]);
  });

  it("reads a value's mention with what was noted at the event", () => {
    const parameters = mentionedFromParameters([{ key: "temperature", type: ParameterType.Float, unit: "°C", choices: null } as never], { temperature: 37 });
    render(
      <ParameterMentionProvider value={{ items: parameters }}>
        <DocumentView plugins={[ParameterMentionPlugin]} value={[line({ type: "parameter", parameter: "temperature", children: [{ text: "" }] }) as never]} />
      </ParameterMentionProvider>,
    );
    expect(screen.getByTitle("#temperature: a number in °C, noted at each event")).toBeTruthy();
    // Read at an event, the value stands in the sentence in place of its key.
    expect(screen.getByText("37 °C")).toBeTruthy();
    expect(screen.queryByText("temperature")).toBeNull();
  });

  it("reads a mention as the entity that filled it at an event, says more on hover, and marks one naming nobody", async () => {
    const weight = { key: "weight", type: ParameterType.Float, label: null, description: "Before the injection", unit: "g", choices: null, min: null, max: null };
    const roles = mentionedFromProtocol(
      [{ key: "mouse", direction: RoleDirection.Through, kinds: [{ id: "m", key: "Mouse", label: "Mouse" }], categories: [], tags: [], min: 1, max: 1, implicit: false, allowUnknown: false, parameters: [weight] }],
      [{ id: "p", role: "mouse", parameters: { weight: 24 }, kind: { label: "Mouse" }, entity: { id: "7", name: "Mouse 7" } }],
    );
    render(
      <MemoryRouter>
        <RoleMentionProvider value={{ items: roles }}>
          <DocumentView plugins={[RoleMentionPlugin]} value={[line(chip("mouse"), { text: " then " }, chip("virus")) as never]} />
        </RoleMentionProvider>
      </MemoryRouter>,
    );
    // Filled, the chip names the entity, not the role.
    expect(screen.getByText("Mouse 7")).toBeTruthy();
    expect(screen.queryByText("mouse")).toBeNull();
    expect(screen.getByTitle("@virus is not one of the participants")).toBeTruthy();
    // Hovered: how it takes part, who it was with what was noted, and what is noted each time.
    await act(async () => fireEvent.pointerEnter(screen.getByText("Mouse 7").closest("span")!, { pointerType: "mouse" }));
    expect(await screen.findByText("goes through")).toBeTruthy();
    expect(screen.getByText("· weight 24 g")).toBeTruthy();
    expect(screen.getByText("Before the injection")).toBeTruthy();
  });

  it("starts a tag's participant as applied, any of it", () => {
    expect(mentionedFromRows([blankRole({ key: "antibody", tags: ["antibody"], direction: RoleDirection.In, category: "ANY" })]).get("antibody")?.sentence).toBe("one antibody");
    expect(KindCategory.Reagent).toBe("REAGENT");
  });
});
