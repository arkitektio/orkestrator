// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import type { Value } from "platejs";
import { createPlateEditor, type PlateEditor } from "platejs/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/core/notify", () => ({ reportError: vi.fn() }));
import { reportError } from "@/core/notify";
import { DocumentView } from "./DocumentEditor";
import { documentPlugins } from "./kit";
import { ImagePlugin, insertImageFiles, type PictureProps, type TImageElement } from "./media";

URL.createObjectURL = vi.fn(() => "blob:preview");
URL.revokeObjectURL = vi.fn();

const Picture = ({ media, alt }: PictureProps) => <img data-media={media} alt={alt} />;

const editorUploading = (upload: (file: File) => Promise<string>, value: Value) =>
  createPlateEditor({ plugins: documentPlugins({ plugins: [ImagePlugin.configure({ options: { upload, Picture } })] }), value });

const png = (name = "gel.png") => new File(["x"], name, { type: "image/png" });
const pictures = (children: Value) => children.filter((n) => n.type === "img") as TImageElement[];

describe("pictures", () => {
  it("shows a picture at once, then names it by the id its upload returned", async () => {
    let finish!: (id: string) => void;
    const editor = editorUploading(() => new Promise((resolve) => (finish = resolve)), [{ type: "p", children: [{ text: "" }] }]);
    editor.tf.select(editor.api.start([0])!);

    insertImageFiles(editor, [png(), new File(["x"], "notes.txt", { type: "text/plain" })]);
    expect(pictures(editor.children)).toHaveLength(1);
    expect(pictures(editor.children)[0]).toMatchObject({ type: "img", uploadId: expect.any(String) });
    expect(editor.children[0].type).toBe("img"); // the empty line became the picture

    finish("store-7");
    await waitFor(() => expect(pictures(editor.children)[0].media).toBe("store-7"));
    expect(pictures(editor.children)[0].uploadId).toBeUndefined();
  });

  it("puts a picture below a written line", () => {
    const editor = editorUploading(() => new Promise(() => {}), [{ type: "p", children: [{ text: "Load the gel" }] }]);
    editor.tf.select(editor.api.end([0])!);
    insertImageFiles(editor, [png()]);
    expect(editor.children[0]).toMatchObject({ type: "p" });
    expect(editor.children[1]).toMatchObject({ type: "img" });
  });

  it("takes a picture out again when its upload fails, and says why", async () => {
    const editor = editorUploading(() => Promise.reject(new Error("403")), [{ type: "p", children: [{ text: "Load" }] }]);
    editor.tf.select(editor.api.end([0])!);
    insertImageFiles(editor, [png("tank.png")]);
    await waitFor(() => expect(pictures(editor.children)).toHaveLength(0));
    expect(reportError).toHaveBeenCalledWith(expect.any(Error), "Couldn't upload tank.png");
  });

  it("draws a stored picture through the host, with its caption", () => {
    render(
      <DocumentView
        plugins={[ImagePlugin.configure({ options: { Picture } })]}
        value={[{ type: "img", media: "store-9", caption: "The tank", width: "sm", children: [{ text: "" }] }]}
      />,
    );
    expect(screen.getByAltText("The tank").getAttribute("data-media")).toBe("store-9");
    expect(screen.getByText("The tank").tagName).toBe("FIGCAPTION");
  });

  it("keeps a finished upload named when its naming is undone, and when the picture is redone", async () => {
    const editor = editorUploading(() => Promise.resolve("store-3"), [{ type: "p", children: [{ text: "Load" }] }]);
    editor.tf.select(editor.api.end([0])!);
    insertImageFiles(editor, [png()]);
    await waitFor(() => expect(pictures(editor.children)[0]?.media).toBe("store-3"));

    editor.undo(); // the insert: naming it was not an edit of its own
    expect(pictures(editor.children)).toHaveLength(0);
    editor.redo();
    expect(pictures(editor.children)[0]).toMatchObject({ media: "store-3" });
    expect(pictures(editor.children)[0].uploadId).toBeUndefined();
  });

  it("drops a picture that is only a link: it could never be saved", () => {
    const editor = editorUploading(() => new Promise(() => {}), [{ type: "p", children: [{ text: "Load" }] }]);
    editor.tf.insertNodes({ type: "img", url: "https://x/y.png", children: [{ text: "" }] }, { at: [1] });
    expect(pictures(editor.children)).toHaveLength(0);
  });

  it("uploads a picture pasted into the editor, and leaves other pastes alone", () => {
    // jsdom has no isContentEditable, so Slate ignores a synthetic paste: call the plugin's handler as Plate does.
    const upload = vi.fn(() => new Promise<string>(() => {}));
    const editor = editorUploading(upload, [{ type: "p", children: [{ text: "" }] }]) as PlateEditor;
    editor.tf.select(editor.api.start([0])!);
    const paste = (files: File[]) => {
      const event = { clipboardData: { files }, preventDefault: vi.fn() } as unknown as React.ClipboardEvent;
      return editor.getPlugin(ImagePlugin).handlers.onPaste!({ ...editor.getEditorPlugin?.(ImagePlugin), editor, event } as never);
    };

    expect(paste([])).toBe(false);
    expect(paste([png("shot.png")])).toBe(true);
    expect(upload).toHaveBeenCalledTimes(1);
    expect(pictures(editor.children)[0]).toMatchObject({ uploadId: expect.any(String) });
  });
});
