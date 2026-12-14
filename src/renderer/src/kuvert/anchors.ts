/**
 * Anchors (spans of a mail's text an app marked) found again in what is shown.
 *
 * An anchor quotes the plain text (`exact`, with `prefix` and `suffix`); the
 * HTML shows the same words with other whitespace (a `<br>` where the text
 * has a newline, none at all between two cells). So both sides are compared
 * with every whitespace character dropped, and the match is mapped back.
 */

export type Quote = { id: string; exact: string; prefix?: string; suffix?: string };

const WS = /\s/;
const compact = (text: string) => text.replace(/\s+/g, "");

const commonSuffix = (a: string, b: string) => {
  let n = 0;
  while (n < a.length && n < b.length && a[a.length - 1 - n] === b[b.length - 1 - n]) n++;
  return n;
};

const commonPrefix = (a: string, b: string) => {
  let n = 0;
  while (n < a.length && n < b.length && a[n] === b[n]) n++;
  return n;
};

/**
 * Where `quote` is in `text`, both already compacted: `[start, end)`, or null.
 * Of several occurrences, the one whose surroundings agree most with the
 * quote's prefix and suffix.
 */
export const findQuote = (text: string, quote: Omit<Quote, "id">): [number, number] | null => {
  const exact = compact(quote.exact);
  if (!exact) return null;
  const prefix = compact(quote.prefix ?? "");
  const suffix = compact(quote.suffix ?? "");
  let best: [number, number] | null = null;
  let bestScore = -1;
  for (let at = text.indexOf(exact); at !== -1; at = text.indexOf(exact, at + 1)) {
    const end = at + exact.length;
    const score =
      commonSuffix(text.slice(Math.max(0, at - prefix.length), at), prefix) +
      commonPrefix(text.slice(end, end + suffix.length), suffix);
    if (score > bestScore) [best, bestScore] = [[at, end], score];
  }
  return best;
};

/** Each quote's compact range in `text`, those that overlap an earlier one dropped. */
const place = (text: string, quotes: readonly Quote[]) => {
  const placed: { id: string; start: number; end: number }[] = [];
  for (const quote of quotes) {
    const found = findQuote(text, quote);
    if (!found) continue;
    const [start, end] = found;
    if (placed.some((p) => start < p.end && p.start < end)) continue;
    placed.push({ id: quote.id, start, end });
  }
  return placed.sort((a, b) => a.start - b.start);
};

export type Segment = { text: string; anchor?: string };

/** Plain text cut into runs, each quoted one naming its anchor. */
export const splitText = (text: string, quotes: readonly Quote[]): Segment[] => {
  // The original index of each non-whitespace character.
  const index: number[] = [];
  for (let i = 0; i < text.length; i++) if (!WS.test(text[i])) index.push(i);
  const segments: Segment[] = [];
  let cursor = 0;
  for (const { id, start, end } of place(compact(text), quotes)) {
    const from = index[start];
    const to = index[end - 1] + 1;
    if (from > cursor) segments.push({ text: text.slice(cursor, from) });
    segments.push({ text: text.slice(from, to), anchor: id });
    cursor = to;
  }
  if (cursor < text.length) segments.push({ text: text.slice(cursor) });
  return segments;
};

export const MARK = "data-kuvert-anchor";

/** Take the marks of an earlier pass out again, leaving their text. */
const unmark = (body: HTMLElement) => {
  const marks = body.querySelectorAll(`mark[${MARK}]`);
  if (marks.length === 0) return;
  marks.forEach((mark) => mark.replaceWith(...Array.from(mark.childNodes)));
  body.normalize();
};

/**
 * Wrap each quote found in `body`'s text in `<mark data-kuvert-anchor=id>`:
 * one mark per text node it crosses (a quote over a `<br>` is two marks).
 * Marks of an earlier call are replaced. Returns the ids it placed.
 */
export const markAnchors = (body: HTMLElement, quotes: readonly Quote[]): string[] => {
  unmark(body);
  const doc = body.ownerDocument;
  const walker = doc.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  // Each non-whitespace character: its node and offset there.
  const at: { node: Text; offset: number }[] = [];
  let chars = "";
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node as Text;
    const value = text.data;
    for (let i = 0; i < value.length; i++) {
      if (WS.test(value[i])) continue;
      at.push({ node: text, offset: i });
      chars += value[i];
    }
  }

  // Per text node, the slices to wrap.
  const slices = new Map<Text, { start: number; end: number; id: string }[]>();
  const placed = place(chars, quotes);
  for (const { id, start, end } of placed) {
    for (let i = start; i < end; ) {
      const { node, offset } = at[i];
      let last = offset;
      while (i + 1 < end && at[i + 1].node === node) last = at[++i].offset;
      i++;
      const list = slices.get(node) ?? [];
      list.push({ start: offset, end: last + 1, id });
      slices.set(node, list);
    }
  }

  // From the end of each node, so the earlier offsets stay where they are.
  for (const [node, list] of slices) {
    for (const { start, end, id } of list.sort((a, b) => b.start - a.start)) {
      const quoted = node.splitText(start);
      quoted.splitText(end - start);
      const mark = doc.createElement("mark");
      mark.setAttribute(MARK, id);
      quoted.replaceWith(mark);
      mark.appendChild(quoted);
    }
  }
  return placed.map((p) => p.id);
};
