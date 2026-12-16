/**
 * A comment's body as every Arkitekt service stores it: the Plate value the
 * editor wrote, as JSON (`Comment.descendants`). Paragraphs, quotes, lists and
 * links are the rich-text package's nodes; a mention of a person is kursiv's
 * (arkitektio/kursiv, `comment.py`, which every service checks a body with),
 * `{ type: "mention", user: <user sub>, label: <name shown> }`: the service
 * reads `user` to fill `mentions` (and `label` into `text`), and refuses a
 * mention without it. Not Plate's own `key` / `value`.
 *
 * Pure, so it runs in vitest's node environment.
 */
import { fromText, isEmpty, type RichNode } from "../richtext/nodes";

/** Plate's mention element type (`KEYS.mention`). */
export const MENTION = "mention";

/** A mention of a person: `user` is their user sub, `label` the name shown when written. */
export type MentionNode = RichNode & { type: typeof MENTION; user: string; label?: string };

/** The node for mentioning `user` (a sub), shown as `label`. */
export const mentionNode = (user: string, label: string): MentionNode => ({ type: MENTION, user, label, children: [{ text: "" }] });

/** Who a mention names (a sub) and the name it was written with; null for any other node. */
export const mentionOf = (node: RichNode): { user: string; label?: string } | null => {
  const mention = node as Partial<MentionNode>;
  if (node.type !== MENTION || typeof mention.user !== "string" || !mention.user) return null;
  return { user: mention.user, label: typeof mention.label === "string" ? mention.label : undefined };
};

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
    const user = mentionOf(node)?.user;
    if (user && !found.includes(user)) found.push(user);
    node.children?.forEach(walk);
  };
  body.forEach(walk);
  return found;
};

/** Nothing to send: no text and no mention. */
export const isBlank = (body: readonly RichNode[]) => isEmpty(body) && mentionedIn(body).length === 0;
