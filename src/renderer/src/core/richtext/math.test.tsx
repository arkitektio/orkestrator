// @vitest-environment jsdom
import { MarkdownPlugin } from "@platejs/markdown";
import { render } from "@testing-library/react";
import { KEYS, type Value } from "platejs";
import { createPlateEditor } from "platejs/react";
import { describe, expect, it, vi } from "vitest";

Element.prototype.scrollIntoView = vi.fn();
import { ALL_COMMANDS } from "./document/commands";
import { DocumentView } from "./document/DocumentEditor";
import { documentPlugins } from "./document/kit";
import { equationText, isEmpty, plainText, type RichNode } from "./nodes";
import { RichTextView } from "./RichText";

const value: RichNode[] = [
  {
    type: "p",
    children: [{ text: "Energy is " }, { type: KEYS.inlineEquation, texExpression: "E = mc^2", children: [{ text: "" }] }, { text: "." }],
  },
  { type: KEYS.equation, texExpression: "\\frac{\\mathrm{d}m}{\\mathrm{d}t} = \\frac{m_\\infty - m}{\\tau_m}", children: [{ text: "" }] },
];

describe("equations in Plate JSON", () => {
  it("are drawn by KaTeX in a comment and in a document", () => {
    for (const view of [<RichTextView value={value} />, <DocumentView value={value} />]) {
      const { container, unmount } = render(view);
      expect(container.querySelectorAll(".katex").length).toBe(2);
      expect(container.querySelector(".katex-display")).not.toBeNull();
      expect(container.querySelector(".katex-error")).toBeNull();
      unmount();
    }
  });

  it("count as content, and read as $…$ in plain text", () => {
    const only: RichNode[] = [{ type: KEYS.equation, texExpression: "x^2", children: [{ text: "" }] }];
    expect(isEmpty(only)).toBe(false);
    expect(isEmpty([{ type: KEYS.equation, texExpression: "", children: [{ text: "" }] }])).toBe(true);
    expect(plainText(value[0])).toBe("Energy is $E = mc^2$.");
    expect(equationText(value[1])).toMatch(/^\$\$.*\$\$$/);
  });

  it("come from Markdown with $ and $$", () => {
    const editor = createPlateEditor({ plugins: documentPlugins() });
    const nodes = editor.getApi(MarkdownPlugin).markdown.deserialize("Mass $m$ moves.\n\n$$\nF = ma\n$$");
    expect(nodes[0].children).toContainEqual(expect.objectContaining({ type: KEYS.inlineEquation, texExpression: "m" }));
    expect(nodes[1]).toMatchObject({ type: KEYS.equation, texExpression: "F = ma" });
  });

  it("are offered by the slash menu", () => {
    const editor = createPlateEditor({ plugins: documentPlugins(), value: [{ type: "p", children: [{ text: "" }] }] as Value });
    editor.tf.select(editor.api.start([0])!);
    ALL_COMMANDS.find((c) => c.id === KEYS.equation)!.run(editor);
    expect(editor.children.map((block) => block.type)).toContain(KEYS.equation);
  });
});
