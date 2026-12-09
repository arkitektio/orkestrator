import { BlockPlaceholderPlugin } from "platejs/react";
import { type AnyPluginConfig, KEYS, NormalizeTypesPlugin } from "platejs";
import type { RichNode } from "../nodes";

/**
 * A document whose first block is its title: a heading that is always there,
 * always first, never dragged, and that is what the document is called (a
 * protocol's name). It is marked `title: true`, so a document that only
 * happens to open with a heading is not taken for one with a title.
 */
export type TitleNode = RichNode & { type: "h1"; title: true };

export const titleNode = (text: string, children?: readonly RichNode[]): TitleNode => ({
  type: KEYS.h1 as "h1",
  title: true,
  children: children?.length ? children : [{ text }],
});

/** Whether a document already opens with its title. */
export const hasTitle = (value: readonly RichNode[] | null | undefined): boolean => {
  const first = value?.[0] as (RichNode & { title?: unknown }) | undefined;
  return first?.type === KEYS.h1 && first.title === true;
};

/**
 * Text of a node with its inline chips read as words: `inline` says what an
 * element without text stands for (a mention: its key), else it counts as
 * nothing.
 */
export const textOf = (node: RichNode, inline?: (element: RichNode) => string | undefined): string => {
  if (node.text !== undefined) return node.text;
  const own = inline?.(node);
  if (own !== undefined) return own;
  return (node.children ?? []).map((child) => textOf(child, inline)).join("");
};

/** What a titled document is called: its first block's text, one line. */
export const titleOf = (value: readonly RichNode[], inline?: (element: RichNode) => string | undefined): string =>
  value[0] ? textOf(value[0], inline).replace(/\s+/g, " ").trim() : "";

/**
 * The document opening with its title. One already titled keeps it (with its
 * chips), unless `name` is said to be what it is called now and the title no
 * longer reads so: then the title is `name` again. One without gets `name` put
 * in front.
 */
export const withTitle = (
  value: readonly RichNode[] | null | undefined,
  name: string,
  { authoritative = false, inline }: { authoritative?: boolean; inline?: (element: RichNode) => string | undefined } = {},
): RichNode[] => {
  const body = value ? [...value] : [];
  if (hasTitle(body)) {
    if (!authoritative || titleOf(body, inline) === name.replace(/\s+/g, " ").trim()) return body;
    return [titleNode(name), ...body.slice(1)];
  }
  // Nothing under it yet: a line to write in.
  return [titleNode(name), ...(body.length ? body : [{ type: KEYS.p, children: [{ text: "" }] }])];
};

/** The document as it is sent: its first block marked as the title, whatever was done to it. */
export const markTitle = (value: readonly RichNode[]): RichNode[] =>
  value.length ? [{ ...value[0], type: KEYS.h1, title: true } as RichNode, ...value.slice(1)] : [titleNode("")];

/**
 * What a titled document's editor adds: the first block is forced to be a
 * heading (turned back into one, or made when it is gone), and reads
 * `placeholder` while empty.
 */
export const titlePlugins = (placeholder: string): AnyPluginConfig[] => [
  NormalizeTypesPlugin.configure({ options: { rules: [{ path: [0], strictType: KEYS.h1 }] } }),
  BlockPlaceholderPlugin.configure({
    options: {
      className: "before:pointer-events-none before:absolute before:text-muted-foreground/40 before:content-[attr(placeholder)]",
      placeholders: { [KEYS.h1]: placeholder },
      query: ({ path }) => path.length === 1 && path[0] === 0,
    },
  }),
];

/** The look of a titled document's title, on the content of an editor or a view: the page's heading, across its width. */
export const TITLED = [
  "[&>h1:first-child]:relative [&>h1:first-child]:mt-0 [&>h1:first-child]:mb-4 [&>h1:first-child]:break-words",
  "[&>h1:first-child]:text-3xl [&>h1:first-child]:font-semibold [&>h1:first-child]:leading-tight [&>h1:first-child]:tracking-tight",
].join(" ");
