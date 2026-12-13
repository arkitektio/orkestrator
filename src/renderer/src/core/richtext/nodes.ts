/** A rich-text document as Plate stores it: the parts the app reads, and the helpers around them. */

/** The parts of a Plate node the app reads; everything else is ignored. */
export type RichNode = {
  type?: string;
  text?: string;
  children?: readonly RichNode[];
  url?: string;
  listStyleType?: string;
  indent?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  code?: boolean;
  /** An equation's TeX (`equation` / `inline_equation`). */
  texExpression?: string;
};

/** Plate's equation nodes: void, their content in `texExpression`. */
export const EQUATION = "equation";
export const INLINE_EQUATION = "inline_equation";

/** An equation as text: `$…$` inline, `$$…$$` on its own, as Markdown writes them. */
export const equationText = (node: RichNode): string | null =>
  node.type === INLINE_EQUATION ? `$${node.texExpression ?? ""}$` : node.type === EQUATION ? `$$${node.texExpression ?? ""}$$` : null;

const SAFE_URL = /^(https?:|mailto:)/i;

/** Only links a reader can follow safely keep their href. */
export const safeUrl = (url: string | undefined) => (url && SAFE_URL.test(url.trim()) ? url.trim() : undefined);

export const plainText = (node: RichNode): string => {
  if (node.text !== undefined) return node.text;
  if (node.type === EQUATION || node.type === INLINE_EQUATION) return node.texExpression?.trim() ? equationText(node)! : "";
  return (node.children ?? []).map(plainText).join("");
};

/** Nothing typed yet (a list bullet or empty quote alone does not count). */
export const isEmpty = (value: readonly RichNode[]) => value.every((node) => plainText(node).trim() === "");

/**
 * Plain text as a document: one paragraph per line, and each run of lines
 * starting with ">" as one quote (one level of ">" taken off). Seeds the
 * editor from a text body and from the quoted original of a reply.
 */
export const fromText = (text: string): RichNode[] => {
  const nodes: RichNode[] = [];
  let quote: string[] | null = null;
  const flush = () => {
    if (quote) nodes.push({ type: "blockquote", children: [{ text: quote.join("\n") }] });
    quote = null;
  };
  for (const line of text.split("\n")) {
    if (line.startsWith(">")) {
      (quote ??= []).push(line.replace(/^> ?/, ""));
      continue;
    }
    flush();
    nodes.push({ type: "p", children: [{ text: line }] });
  }
  flush();
  return nodes.length ? nodes : [{ type: "p", children: [{ text: "" }] }];
};
