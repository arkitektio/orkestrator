// @vitest-environment jsdom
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
const editorWith = (value: Value) => createPlateEditor({ plugins: documentPlugins({ plugins: [RoleMentionPlugin, RoleTriggerPlugin] }), value });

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
      <RoleMentionProvider value={{ roles: mentionedFromRows([mouse]), propose: vi.fn() }}>
        <DocumentEditor editor={editor as never} />
      </RoleMentionProvider>,
    );
    editor.tf.select(editor.api.end([0])!);
    await act(async () => editor.tf.insertText("@"));
    const input = await screen.findByRole("combobox");
    fireEvent.change(input, { target: { value: "mou" } });
    await act(async () => fireEvent.keyDown(input, { key: "Enter" }));
    expect([...mentionedKeys(editor.children)]).toEqual(["mouse"]);
    expect(JSON.stringify(editor.children)).not.toContain("role_input");
  });

  it("offers kinds, a tag and the kinds filed under it, and names the participant the wizard makes", async () => {
    const editor = editorWith([{ type: "p", children: [{ text: "Add " }] }]);
    let added!: (key: string) => void;
    const propose = vi.fn((_draft: ParticipantDraft, onAdded: (key: string) => void) => (added = onAdded));
    render(
      <RoleMentionProvider value={{ roles: new Map(), propose }}>
        <DocumentEditor editor={editor as never} />
      </RoleMentionProvider>,
    );
    editor.tf.select(editor.api.end([0])!);
    await act(async () => editor.tf.insertText("@"));
    const input = await screen.findByRole("combobox");
    fireEvent.change(input, { target: { value: "antib" } });
    expect(await screen.findByText("Any antibody")).toBeTruthy();
    expect(screen.getByText("anti-NeuN")).toBeTruthy();
    expect(screen.getByText("anti-GFP")).toBeTruthy(); // filed under the tag, though its name does not match
    expect(screen.getByText("New kind “antib”")).toBeTruthy();

    await act(async () => fireEvent.click(screen.getByText("Any antibody")));
    expect(propose.mock.calls[0]![0]).toEqual({ tags: ["antibody"] });
    await act(async () => added("antibody"));
    expect([...mentionedKeys(editor.children)]).toEqual(["antibody"]);
  });

  it("reads a mention with who filled it at an event, and marks one naming nobody", () => {
    const roles = mentionedFromProtocol(
      [{ key: "mouse", direction: RoleDirection.ActedOn, kinds: [{ id: "m", key: "Mouse", label: "Mouse" }], categories: [], tags: [], min: 1, max: 1, implicit: false, parameters: [] }],
      [{ role: "mouse", entity: { name: "Mouse 7" } }],
    );
    render(
      <RoleMentionProvider value={{ roles }}>
        <DocumentView plugins={[RoleMentionPlugin]} value={[line(chip("mouse"), { text: " then " }, chip("virus")) as never]} />
      </RoleMentionProvider>,
    );
    expect(screen.getByText("· Mouse 7")).toBeTruthy();
    expect(screen.getByTitle("@mouse: one Mouse")).toBeTruthy();
    expect(screen.getByTitle("@virus is not one of the participants")).toBeTruthy();
  });

  it("starts a tag's participant as applied, any of it", () => {
    expect(mentionedFromRows([blankRole({ key: "antibody", tags: ["antibody"], direction: RoleDirection.Applied, category: "ANY" })]).get("antibody")?.sentence).toBe("one antibody");
    expect(KindCategory.Reagent).toBe("REAGENT");
  });
});
