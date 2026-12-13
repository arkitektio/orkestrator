/**
 * TeX typeset by KaTeX: one renderer for every place the app shows math (rich-text equations,
 * a mechanism's definition). Rendered to an HTML string once per text and cached.
 */
import "katex/dist/katex.min.css";
import katex from "katex";
import { useMemo } from "react";

const CACHE = new Map<string, string>();
const CACHE_LIMIT = 2000;

/** KaTeX's HTML for `tex`; a malformed one renders its source in the error colour, never throws. */
export const texToHtml = (tex: string, display = false): string => {
  const key = `${display ? "D" : "I"}${tex}`;
  let html = CACHE.get(key);
  if (html === undefined) {
    html = katex.renderToString(tex, { displayMode: display, throwOnError: false, output: "htmlAndMathml", strict: false });
    if (CACHE.size >= CACHE_LIMIT) CACHE.clear();
    CACHE.set(key, html);
  }
  return html;
};

/**
 * TeX, typeset. `display` centres it on a line of its own; `displayStyle` keeps it inline but
 * draws fractions and sums full size (an equation in a table cell).
 */
export const Tex = ({
  tex,
  title,
  display = false,
  displayStyle = false,
  className,
}: {
  tex: string;
  title?: string;
  display?: boolean;
  displayStyle?: boolean;
  className?: string;
}) => {
  const html = useMemo(() => texToHtml(displayStyle && !display ? `\\displaystyle ${tex}` : tex, display), [tex, display, displayStyle]);
  return <span title={title} className={className} dangerouslySetInnerHTML={{ __html: html }} />;
};
