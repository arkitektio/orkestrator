// @vitest-environment jsdom
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MarkdownPlugin } from "@platejs/markdown";
import { createPlateEditor } from "platejs/react";
import { KEYS, type Value } from "platejs";
import { describe, expect, it, vi } from "vitest";

// jsdom draws nothing, so it cannot scroll: the menu keeps its active row in view.
Element.prototype.scrollIntoView = vi.fn();
import { ALL_COMMANDS, insertBlock, setBlockType } from "./commands";
import { DocumentEditor, DocumentView } from "./DocumentEditor";
import { documentPlugins } from "./kit";

const editorWith = (value: Value) => createPlateEditor({ plugins: documentPlugins(), nodeId: { initialValueIds: "always" }, value });
const at = (editor: ReturnType<typeof editorWith>, path: number[]) => editor.tf.select(editor.api.start(path)!);
const command = (id: string) => ALL_COMMANDS.find((c) => c.id === id)!;

describe("document kit", () => {
  it("gives every block of an old document an id when opened", () => {
    const editor = editorWith([{ type: "p", children: [{ text: "one" }] }, { type: "p", children: [{ text: "two" }] }]);
    expect(editor.children.every((block) => typeof block.id === "string")).toBe(true);
  });

  it("turns an empty line into the picked list, and starts one below a written line", () => {
    const editor = editorWith([{ type: "p", children: [{ text: "" }] }]);
    at(editor, [0]);
    insertBlock(editor, KEYS.listTodo);
    expect(editor.children[0]).toMatchObject({ type: "p", listStyleType: "todo", indent: 1 });

    const written = editorWith([{ type: "p", children: [{ text: "Anaesthetize" }] }]);
    at(written, [0]);
    insertBlock(written, KEYS.ol);
    expect(written.children[1]).toMatchObject({ listStyleType: "decimal", indent: 1 });
    expect(written.children[0]).toMatchObject({ type: "p", children: [{ text: "Anaesthetize" }] });
  });

  it("puts a callout of the picked sort where the empty line was", () => {
    const editor = editorWith([{ type: "p", children: [{ text: "Before" }] }, { type: "p", children: [{ text: "" }] }]);
    at(editor, [1]);
    command("callout-warning").run(editor);
    const types = editor.children.map((block) => block.type);
    expect(types.slice(0, 2)).toEqual(["p", KEYS.callout]);
    expect(editor.children[1]).toMatchObject({ variant: "warning" });
  });

  it("inserts columns and a divider", () => {
    const editor = editorWith([{ type: "p", children: [{ text: "x" }] }]);
    at(editor, [0]);
    command("columns-2").run(editor);
    const group = editor.children.find((block) => block.type === KEYS.columnGroup);
    expect(group?.children).toHaveLength(2);

    const ruled = editorWith([{ type: "p", children: [{ text: "x" }] }]);
    at(ruled, [0]);
    command(KEYS.hr).run(ruled);
    expect(ruled.children.map((block) => block.type)).toContain(KEYS.hr);
  });

  it("turns a block into a heading and back, dropping its list", () => {
    const editor = editorWith([{ type: "p", indent: 1, listStyleType: "disc", children: [{ text: "Step" }] }]);
    at(editor, [0]);
    setBlockType(editor, KEYS.h2);
    expect(editor.children[0]).toMatchObject({ type: KEYS.h2, children: [{ text: "Step" }] });
    expect(editor.children[0]!.listStyleType).toBeUndefined();
  });

  it("reads pasted Markdown into headings, steps and checklists", () => {
    const editor = editorWith([{ type: "p", children: [{ text: "" }] }]);
    const nodes = editor.getApi(MarkdownPlugin).markdown.deserialize("## Prep\n\n1. Thaw\n2. Spin\n\n- [ ] Label tubes\n\n**Keep on ice**");
    const types = nodes.map((node) => node.type);
    expect(types[0]).toBe(KEYS.h2);
    expect(nodes.some((node) => node.listStyleType === "decimal")).toBe(true);
    expect(nodes.some((node) => node.listStyleType === "todo")).toBe(true);
    expect(JSON.stringify(nodes)).toContain('"bold":true');
  });

  it("draws every block when read", () => {
    const value: Value = [
      { type: "h1", children: [{ text: "AAV injection" }] },
      { type: KEYS.callout, variant: "warning", children: [{ type: "p", children: [{ text: "Wear gloves" }] }] },
      { type: "p", indent: 1, listStyleType: "todo", checked: true, children: [{ text: "Label tubes" }] },
      { type: KEYS.toggle, children: [{ text: "Troubleshooting" }] },
      { type: KEYS.hr, children: [{ text: "" }] },
      {
        type: KEYS.columnGroup,
        children: [
          { type: KEYS.column, width: "50%", children: [{ type: "p", children: [{ text: "Left" }] }] },
          { type: KEYS.column, width: "50%", children: [{ type: "p", children: [{ text: "Right" }] }] },
        ],
      },
      { type: "p", children: [{ text: "37", highlight: true }, { text: "CO" }, { text: "2", subscript: true }] },
    ];
    const { container } = render(<DocumentView value={value as never} />);
    expect(container.querySelector("h1")?.textContent).toBe("AAV injection");
    expect(screen.getByLabelText("Safety")).toBeTruthy();
    expect(container.querySelector("[role=checkbox]")?.getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("button", { name: "Unfold" })).toBeTruthy();
    expect(container.querySelector("hr")).toBeTruthy();
    expect(screen.getByText("Right")).toBeTruthy();
    expect(container.querySelector("mark")?.textContent).toBe("37");
    expect(container.querySelector("sub")?.textContent).toBe("2");
  });

  it("opens the slash menu on /, filters it, and inserts the picked block", async () => {
    const editor = editorWith([{ type: "p", children: [{ text: "" }] }]);
    render(<DocumentEditor editor={editor as never} />);
    at(editor, [0]);
    await act(async () => editor.tf.insertText("/"));
    const input = await screen.findByRole("combobox");
    expect(screen.getByText("Critical step")).toBeTruthy();
    fireEvent.change(input, { target: { value: "safe" } });
    expect(screen.queryByText("Critical step")).toBeNull();
    await act(async () => fireEvent.keyDown(input, { key: "Enter" }));
    expect(editor.children.some((block) => block.type === KEYS.callout && block.variant === "warning")).toBe(true);
    expect(JSON.stringify(editor.children)).not.toContain(KEYS.slashInput);
  });

  it("lets two editors with drag handles be open at once (kept-alive tabs)", () => {
    const one = editorWith([{ type: "p", children: [{ text: "one" }] }]);
    const two = editorWith([{ type: "p", children: [{ text: "two" }] }]);
    render(
      <>
        <DocumentEditor editor={one as never} />
        <DocumentEditor editor={two as never} />
      </>,
    );
    // One paragraph each, one grip each; both under their own provider, sharing react-dnd's one backend.
    expect(screen.getAllByRole("button", { name: "Drag to move" })).toHaveLength(2);
  });
});
