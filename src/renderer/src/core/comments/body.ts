/**
 * A comment's body as every Arkitekt service stores it: the Plate value the
 * editor wrote, as JSON (`Comment.descendants`). Paragraphs, quotes, lists and
 * links are the rich-text package's nodes; a mention of a person is Plate's
 * mention node, `{ type: "mention", key: <user sub>, value: <name shown> }`,
 * which the service reads to fill `mentions` (and `text`).
 *
 * Pure, so it runs in vitest's node environment.
 */
import { fromText, isEmpty, type RichNode } from "../richtext/nodes";

/** Plate's mention element type (`KEYS.mention`). */
export const MENTION = "mention";

/** A mention of a person: `key` is their user sub, `value` the name shown when written. */
export type MentionNode = RichNode & { type: typeof MENTION; key: string; value?: string };

export type CommentBody = RichNode[];

const isNode = (value: unknown): value is RichNode => !!value && typeof value === "object" && !Array.isArray(value);

/**
 * The body to draw from what the service returned: its JSON when that is a
 * Plate value, else the plain `text` as paragraphs (a body some other writer
 * stored), so a comment always shows something.
 */
export const bodyOf = (descendants: unknown, text?: string | null): CommentBody =>
  Array.isArray(descendants) && descendants.length > 0 && descendants.every(isNode) ? (descendants as CommentBody) : fromText(text ?? "");

/** The user subs a body mentions, each once, in order. */
export const mentionedIn = (body: readonly RichNode[]): string[] => {
  const found: string[] = [];
  const walk = (node: RichNode) => {
    const mention = node as Partial<MentionNode>;
    if (node.type === MENTION && typeof mention.key === "string" && !found.includes(mention.key)) found.push(mention.key);
    node.children?.forEach(walk);
  };
  body.forEach(walk);
  return found;
};

/** Nothing to send: no text and no mention. */
export const isBlank = (body: readonly RichNode[]) => isEmpty(body) && mentionedIn(body).length === 0;
