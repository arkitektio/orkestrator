import { insertCallout } from "@platejs/callout";
import { insertColumnGroup } from "@platejs/layout";
import {
  AlertTriangle,
  ChevronRight,
  Columns2,
  Columns3,
  Heading1,
  Heading2,
  Heading3,
  Info,
  Lightbulb,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  OctagonAlert,
  Pilcrow,
  Quote,
  Radical,
  Sigma,
  type LucideIcon,
} from "lucide-react";
import { KEYS, PathApi, type TElement } from "platejs";
import type { PlateEditor } from "platejs/react";
import { insertEquation, insertInlineEquation } from "../math";
import type { CalloutVariant } from "./elements";

/** One thing a document can have inserted: from the slash menu or the toolbar's "Insert". */
export type BlockCommand = {
  id: string;
  label: string;
  group: string;
  icon: LucideIcon;
  keywords?: readonly string[];
  run: (editor: PlateEditor) => void;
};

const LIST_TYPES: Record<string, string> = { [KEYS.ul]: "disc", [KEYS.ol]: "decimal", [KEYS.listTodo]: "todo" };

/** What a block is, as the menus name it: lists by their style, the rest by type. */
export const blockKindOf = (block: TElement): string => {
  const style = block.listStyleType as string | undefined;
  if (!style) return block.type;
  return style === "todo" ? KEYS.listTodo : style === "decimal" ? KEYS.ol : KEYS.ul;
};

/**
 * Insert a block after the caret's, taking the caret's place when that one is
 * empty (a slash typed on an empty line becomes the block). A list or a
 * callout, a divider, columns each have their own way in.
 */
export const insertBlock = (editor: PlateEditor, type: string, insert?: (editor: PlateEditor) => void) => {
  editor.tf.withoutNormalizing(() => {
    const entry = editor.api.block();
    if (!entry) return;
    const [current, path] = entry;
    const empty = editor.api.isEmpty(current);
    if (empty && blockKindOf(current) === type && !insert) return;

    if (type in LIST_TYPES) {
      // An empty line becomes the list item; otherwise one is started below.
      if (empty) editor.tf.setNodes({ type: KEYS.p, indent: 1, listStyleType: LIST_TYPES[type] }, { at: path });
      else editor.tf.insertNodes(editor.api.create.block({ indent: 1, listStyleType: LIST_TYPES[type] }), { at: PathApi.next(path), select: true });
      return;
    }
    if (insert) insert(editor);
    else editor.tf.insertNodes(editor.api.create.block({ type }), { at: PathApi.next(path), select: true });
    if (empty) editor.tf.removeNodes({ previousEmptyBlock: true });
  });
};

/** Turn the caret's blocks into `type`, keeping their text: the toolbar's "Text / Heading / Quote". */
export const setBlockType = (editor: PlateEditor, type: string) => {
  editor.tf.withoutNormalizing(() => {
    for (const [node, path] of editor.api.blocks({ mode: "lowest" })) {
      if (node.listStyleType) editor.tf.unsetNodes(["listStyleType", "indent", "checked"], { at: path });
      if (type === KEYS.blockquote) editor.tf.toggleBlock(type, { at: path });
      else if (node.type !== type) editor.tf.setNodes({ type }, { at: path });
    }
  });
};

const callout = (variant: CalloutVariant) => (editor: PlateEditor) => insertCallout(editor, { select: true, variant });
const columns = (count: number) => (editor: PlateEditor) => insertColumnGroup(editor, { columns: count, select: true });
const divider = (editor: PlateEditor) => {
  const path = editor.api.block()?.[1];
  if (!path) return;
  editor.tf.insertNodes([{ type: KEYS.hr, children: [{ text: "" }] }, editor.api.create.block()], { at: PathApi.next(path), select: true });
};

export const TEXT_COMMANDS: readonly BlockCommand[] = [
  { id: KEYS.p, label: "Text", group: "Text", icon: Pilcrow, keywords: ["paragraph"], run: (e) => insertBlock(e, KEYS.p) },
  { id: KEYS.h1, label: "Heading 1", group: "Text", icon: Heading1, keywords: ["title", "h1"], run: (e) => insertBlock(e, KEYS.h1) },
  { id: KEYS.h2, label: "Heading 2", group: "Text", icon: Heading2, keywords: ["section", "h2"], run: (e) => insertBlock(e, KEYS.h2) },
  { id: KEYS.h3, label: "Heading 3", group: "Text", icon: Heading3, keywords: ["subsection", "h3"], run: (e) => insertBlock(e, KEYS.h3) },
  { id: KEYS.ul, label: "Bulleted list", group: "Text", icon: List, keywords: ["unordered", "-"], run: (e) => insertBlock(e, KEYS.ul) },
  { id: KEYS.ol, label: "Numbered steps", group: "Text", icon: ListOrdered, keywords: ["ordered", "numbered", "list", "1."], run: (e) => insertBlock(e, KEYS.ol) },
  { id: KEYS.listTodo, label: "Checklist", group: "Text", icon: ListChecks, keywords: ["todo", "task", "checkbox", "[]"], run: (e) => insertBlock(e, KEYS.listTodo) },
  { id: KEYS.blockquote, label: "Quote", group: "Text", icon: Quote, keywords: ["blockquote", "citation", ">"], run: (e) => insertBlock(e, KEYS.blockquote) },
];

export const BLOCK_COMMANDS: readonly BlockCommand[] = [
  { id: "callout-note", label: "Note", group: "Callouts", icon: Info, keywords: ["callout", "info"], run: (e) => insertBlock(e, KEYS.callout, callout("note")) },
  { id: "callout-tip", label: "Tip", group: "Callouts", icon: Lightbulb, keywords: ["callout", "hint"], run: (e) => insertBlock(e, KEYS.callout, callout("tip")) },
  { id: "callout-warning", label: "Safety", group: "Callouts", icon: AlertTriangle, keywords: ["callout", "warning", "hazard", "caution"], run: (e) => insertBlock(e, KEYS.callout, callout("warning")) },
  { id: "callout-critical", label: "Critical step", group: "Callouts", icon: OctagonAlert, keywords: ["callout", "important", "danger"], run: (e) => insertBlock(e, KEYS.callout, callout("critical")) },
  { id: KEYS.toggle, label: "Toggle", group: "Layout", icon: ChevronRight, keywords: ["fold", "collapse", "details", "troubleshooting"], run: (e) => insertBlock(e, KEYS.toggle) },
  { id: "columns-2", label: "Two columns", group: "Layout", icon: Columns2, keywords: ["columns", "side by side"], run: (e) => insertBlock(e, KEYS.columnGroup, columns(2)) },
  { id: "columns-3", label: "Three columns", group: "Layout", icon: Columns3, keywords: ["columns", "side by side"], run: (e) => insertBlock(e, KEYS.columnGroup, columns(3)) },
  { id: KEYS.hr, label: "Divider", group: "Layout", icon: Minus, keywords: ["hr", "rule", "line", "---"], run: (e) => insertBlock(e, KEYS.hr, divider) },
  {
    id: KEYS.equation,
    label: "Equation",
    group: "Math",
    icon: Sigma,
    keywords: ["math", "formula", "latex", "tex", "katex", "$$"],
    run: (e) => insertBlock(e, KEYS.equation, (editor) => insertEquation(editor, { select: true })),
  },
  {
    id: KEYS.inlineEquation,
    label: "Inline equation",
    group: "Math",
    icon: Radical,
    keywords: ["math", "formula", "latex", "tex", "katex", "$"],
    // In the sentence where the caret is, not a block of its own.
    run: (e) => insertInlineEquation(e),
  },
];

export const ALL_COMMANDS: readonly BlockCommand[] = [...TEXT_COMMANDS, ...BLOCK_COMMANDS];
