import { cn } from "@/core/util/utils";
import type { AnyPluginConfig, Value } from "platejs";
import { Plate, PlateContent, type PlateEditor, usePlateEditor } from "platejs/react";
import { fromText, type RichNode } from "../nodes";
import type { BlockCommand } from "./commands";
import { documentPlugins, documentViewPlugins } from "./kit";
import { DocumentToolbar, SelectionToolbar } from "./toolbar";

/** Every block gets an id (old documents too, when opened): drag, fold and, later, "now at this step" point at it. */
const NODE_IDS = { initialValueIds: "always" } as const;

/** Body text of a document; blocks style themselves (see `elements.tsx`). */
const DOCUMENT = cn(
  "text-sm leading-relaxed outline-none",
  "[&_p]:my-1",
  "[&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:font-mono [&_code]:text-[0.85em]",
);

const valueOf = (initial?: RichNode[] | string) => (typeof initial === "string" || !initial ? fromText(initial ?? "") : initial) as Value;

/** An editor for a long document, starting from `initial`. `plugins` / `commands` are a host's own nodes and blocks. */
export const useDocumentEditor = (initial?: RichNode[] | string, { plugins, commands }: { plugins?: readonly AnyPluginConfig[]; commands?: readonly BlockCommand[] } = {}) =>
  usePlateEditor({ plugins: documentPlugins({ plugins, commands }), nodeId: NODE_IDS, value: valueOf(initial) });

/**
 * A framed document editor: fixed toolbar, then the page, with a selection
 * toolbar floating over marked text. Type "/" for any block, or Markdown
 * ("## ", "- ", "[] ", "> ", "---", "**bold**"); drag a block by its grip.
 */
export const DocumentEditor = ({
  editor,
  placeholder,
  commands,
  className,
  contentClassName,
  onValueChange,
}: {
  editor: PlateEditor;
  placeholder?: string;
  commands?: readonly BlockCommand[];
  className?: string;
  contentClassName?: string;
  /** Every change of the document, as written. */
  onValueChange?: (value: Value) => void;
}) => (
  <div className={cn("rounded-md border border-input", className)}>
    <Plate editor={editor} onValueChange={onValueChange ? ({ value }) => onValueChange(value) : undefined}>
      <DocumentToolbar extra={commands} className="sticky top-0 z-10 rounded-t-md border-b border-input bg-background px-1 py-0.5" />
      <PlateContent placeholder={placeholder} className={cn("min-h-40 py-4 pr-4 pl-10", DOCUMENT, contentClassName)} />
      <SelectionToolbar />
    </Plate>
  </div>
);

/** A document, read only: the same blocks; toggles still fold, links open in the browser. */
export const DocumentView = ({ value, plugins, className }: { value: readonly RichNode[]; plugins?: readonly AnyPluginConfig[]; className?: string }) => {
  const editor = usePlateEditor({ plugins: documentViewPlugins({ plugins }), nodeId: NODE_IDS, value: value as Value }, [value]);
  return (
    <Plate editor={editor} readOnly>
      <PlateContent readOnly className={cn(DOCUMENT, className)} />
    </Plate>
  );
};

export type { BlockCommand } from "./commands";
export type { ComboboxItem } from "./combobox";
export { InlineCombobox } from "./combobox";
export { createTriggerPlugin } from "./trigger";
export { IMAGE_COMMAND, ImagePlugin, insertImageFiles, MAX_IMAGE_BYTES, type ImageWidth, type PictureProps, type TImageElement } from "./media";
