import {
  BlockquoteRules,
  BoldRules,
  CodeRules,
  HeadingRules,
  HighlightRules,
  HorizontalRuleRules,
  ItalicRules,
  MarkComboRules,
  StrikethroughRules,
  SubscriptRules,
  SuperscriptRules,
  UnderlineRules,
} from "@platejs/basic-nodes";
import {
  BlockquotePlugin,
  BoldPlugin,
  CodePlugin,
  H1Plugin,
  H2Plugin,
  H3Plugin,
  HighlightPlugin,
  HorizontalRulePlugin,
  ItalicPlugin,
  KbdPlugin,
  StrikethroughPlugin,
  SubscriptPlugin,
  SuperscriptPlugin,
  UnderlinePlugin,
} from "@platejs/basic-nodes/react";
import { CalloutPlugin } from "@platejs/callout/react";
import { DndPlugin } from "@platejs/dnd";
import { IndentPlugin } from "@platejs/indent/react";
import { ColumnItemPlugin, ColumnPlugin } from "@platejs/layout/react";
import { LinkPlugin } from "@platejs/link/react";
import { BulletedListRules, OrderedListRules, TaskListRules } from "@platejs/list";
import { ListPlugin } from "@platejs/list/react";
import { MarkdownPlugin } from "@platejs/markdown";
import { SlashInputPlugin, SlashPlugin } from "@platejs/slash-command/react";
import { TogglePlugin } from "@platejs/toggle/react";
import { type AnyPluginConfig, ExitBreakPlugin, KEYS, type Path, TrailingBlockPlugin } from "platejs";
import type { PlateEditor, PlatePlugin } from "platejs/react";
import { DndProvider } from "react-dnd";
import { HTML5Backend } from "react-dnd-html5-backend";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { LinkElement, OpenLinkElement } from "../RichText";
import type { BlockCommand } from "./commands";
import { BlockDraggable } from "./drag";
import {
  BlockList,
  BlockquoteElement,
  CalloutElement,
  ColumnElement,
  ColumnGroupElement,
  H1Element,
  H2Element,
  H3Element,
  HighlightLeaf,
  HrElement,
  KbdLeaf,
  ToggleElement,
} from "./elements";
import { mathPlugins } from "../math";
import { insertImageFiles } from "./media";
import { createSlashInputElement } from "./slash";

/** The blocks that indent (and so can be list items, or sit folded under a toggle). */
const INDENTED = [KEYS.p, KEYS.h1, KEYS.h2, KEYS.h3, KEYS.blockquote, KEYS.toggle];

/** What a document is made of, written or read: the same nodes either way. */
const CONTENT: AnyPluginConfig[] = [
  BoldPlugin.configure({
    inputRules: [
      BoldRules.markdown({ variant: "*" }),
      BoldRules.markdown({ variant: "_" }),
      MarkComboRules.markdown({ variant: "boldItalic" }),
      MarkComboRules.markdown({ variant: "boldUnderline" }),
      MarkComboRules.markdown({ variant: "boldItalicUnderline" }),
      MarkComboRules.markdown({ variant: "italicUnderline" }),
    ],
  }),
  ItalicPlugin.configure({ inputRules: [ItalicRules.markdown({ variant: "*" }), ItalicRules.markdown({ variant: "_" })] }),
  UnderlinePlugin.configure({ inputRules: [UnderlineRules.markdown()] }),
  StrikethroughPlugin.configure({ inputRules: [StrikethroughRules.markdown()], shortcuts: { toggle: { keys: "mod+shift+x" } } }),
  CodePlugin.configure({ inputRules: [CodeRules.markdown()], shortcuts: { toggle: { keys: "mod+e" } } }),
  HighlightPlugin.configure({ inputRules: [HighlightRules.markdown({ variant: "==" })], node: { component: HighlightLeaf }, shortcuts: { toggle: { keys: "mod+shift+h" } } }),
  SubscriptPlugin.configure({ inputRules: [SubscriptRules.markdown()], shortcuts: { toggle: { keys: "mod+comma" } } }),
  SuperscriptPlugin.configure({ inputRules: [SuperscriptRules.markdown()], shortcuts: { toggle: { keys: "mod+period" } } }),
  KbdPlugin.withComponent(KbdLeaf),
  H1Plugin.configure({ inputRules: [HeadingRules.markdown()], node: { component: H1Element }, rules: { break: { empty: "reset" } }, shortcuts: { toggle: { keys: "mod+alt+1" } } }),
  H2Plugin.configure({ inputRules: [HeadingRules.markdown()], node: { component: H2Element }, rules: { break: { empty: "reset" } }, shortcuts: { toggle: { keys: "mod+alt+2" } } }),
  H3Plugin.configure({ inputRules: [HeadingRules.markdown()], node: { component: H3Element }, rules: { break: { empty: "reset" } }, shortcuts: { toggle: { keys: "mod+alt+3" } } }),
  BlockquotePlugin.configure({ inputRules: [BlockquoteRules.markdown()], node: { component: BlockquoteElement } }),
  HorizontalRulePlugin.configure({ inputRules: [HorizontalRuleRules.markdown({ variant: "-" }), HorizontalRuleRules.markdown({ variant: "_" })], node: { component: HrElement } }),
  CalloutPlugin.withComponent(CalloutElement),
  ColumnPlugin.withComponent(ColumnGroupElement),
  ColumnItemPlugin.withComponent(ColumnElement),
  IndentPlugin.configure({ inject: { targetPlugins: INDENTED }, options: { offset: 24 } }),
  TogglePlugin.withComponent(ToggleElement),
  ListPlugin.configure({
    inputRules: [
      BulletedListRules.markdown({ variant: "-" }),
      BulletedListRules.markdown({ variant: "*" }),
      OrderedListRules.markdown({ variant: "." }),
      OrderedListRules.markdown({ variant: ")" }),
      TaskListRules.markdown({ checked: false }),
      TaskListRules.markdown({ checked: true }),
    ],
    inject: { targetPlugins: INDENTED },
    render: { belowNodes: BlockList },
  }),
  ...mathPlugins,
];

/**
 * The plugins of a document being written: everything it is made of, plus
 * "/" for blocks, Markdown typed or pasted, a grip to drag blocks by, ⌘↵ to
 * leave a block, and always an empty line at the end.
 *
 * A host adds its own nodes (`plugins`) and blocks for "/" and "Insert"
 * (`commands`); mikro's protocol gets its participant and quantity chips here.
 */
export const documentPlugins = ({ plugins = [], commands = [] }: { plugins?: readonly AnyPluginConfig[]; commands?: readonly BlockCommand[] } = {}): AnyPluginConfig[] => [
  ...CONTENT,
  LinkPlugin.withComponent(LinkElement),
  SlashPlugin,
  SlashInputPlugin.withComponent(createSlashInputElement(commands)),
  MarkdownPlugin.configure({ options: { remarkPlugins: [remarkGfm, remarkMath] } }),
  ExitBreakPlugin.configure({ shortcuts: { insert: { keys: "mod+enter" }, insertBefore: { keys: "mod+shift+enter" } } }),
  TrailingBlockPlugin,
  (DndPlugin as PlatePlugin).configure({
    // A file dropped on a block lands here, not in the editor's own drop handler.
    options: { onDropFiles: ({ dragItem, editor, target }: { dragItem: { files: FileList }; editor: PlateEditor; target?: Path }) => insertImageFiles(editor, Array.from(dragItem.files), { at: target }) },
    render: {
      aboveNodes: BlockDraggable,
      aboveSlate: ({ children }) => <DndProvider backend={HTML5Backend}>{children}</DndProvider>,
    },
  }),
  ...plugins,
];

/** The plugins of a document being read: the same nodes, links that open. */
export const documentViewPlugins = ({ plugins = [] }: { plugins?: readonly AnyPluginConfig[] } = {}): AnyPluginConfig[] => [
  ...CONTENT,
  LinkPlugin.withComponent(OpenLinkElement),
  ...plugins,
];
