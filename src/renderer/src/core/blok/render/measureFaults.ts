/**
 * What is visibly wrong with a drawing, measured on the live page: what a
 * person sees at once and the source does not show. Sentences for whoever
 * wrote the blok, naming a part by the text on it.
 */

const MAX_FAULTS = 20;
/** Layout rounds: less than this is not seen. */
const SLACK = 1.5;
/** How far a picture's sides may be off its own before it looks stretched. */
const MAX_STRETCH = 0.05;

const quoted = (text: string): string => {
  const line = text.replace(/\s+/g, " ").trim();
  return `"${line.length > 48 ? `${line.slice(0, 48)}…` : line}"`;
};

/** What is written on `element`: a chart keeps a `<style>` among its text. */
const textOf = (element: Element): string => (element instanceof HTMLElement ? element.innerText : (element.textContent ?? "")).trim();

const nameOf = (element: Element): string => {
  const text = textOf(element);
  if (text) return quoted(text);
  const label = element.getAttribute("aria-label") ?? element.getAttribute("alt");
  return label ? quoted(label) : `a <${element.localName}>`;
};

const hasOwnText = (element: Element): boolean =>
  Array.from(element.childNodes).some((node) => node.nodeType === Node.TEXT_NODE && !!node.textContent?.trim());

const clips = (overflow: string) => overflow === "hidden" || overflow === "clip";
const scrolls = (overflow: string) => overflow === "auto" || overflow === "scroll";

/** Text for screen readers is 1px large on purpose. */
const isVisuallyHidden = (box: DOMRect) => box.width <= 1 || box.height <= 1;

const errorOf = (element: Element): string => {
  const parts = Array.from(element.querySelectorAll("div, title")).map((part) => part.textContent?.trim()).filter(Boolean);
  return parts.length > 0 ? parts.join(" ") : (element.textContent?.trim() ?? "");
};

/** `reported` are the ids of parts already known to have failed. */
export const measureFaults = (root: HTMLElement, reported: ReadonlySet<string> = new Set()): string[] => {
  const faults = new Set<string>();
  const frame = root.getBoundingClientRect();

  for (const failed of Array.from(root.querySelectorAll("[data-blok-error]"))) {
    const id = failed.getAttribute("data-blok-error") ?? "";
    if (!reported.has(id)) faults.add(`${id} failed: ${errorOf(failed)}`);
  }

  const outside: Element[] = [];
  const cut: HTMLElement[] = [];
  for (const element of Array.from(root.querySelectorAll<HTMLElement>("*"))) {
    const box = element.getBoundingClientRect();
    if (isVisuallyHidden(box) && !(element instanceof HTMLImageElement)) continue;
    const style = getComputedStyle(element);
    if (style.visibility === "hidden" || element.closest("[data-blok-error]")) continue;

    if (element instanceof HTMLImageElement) {
      if (element.complete && element.naturalWidth === 0) {
        faults.add(`The picture ${element.alt ? quoted(element.alt) : "without a name"} did not load.`);
      } else if (element.naturalWidth > 0 && box.height > 0 && style.objectFit === "fill") {
        const own = element.naturalWidth / element.naturalHeight;
        const shown = element.clientWidth / element.clientHeight;
        if (Math.abs(shown / own - 1) > MAX_STRETCH) {
          faults.add(
            `The picture ${element.alt ? quoted(element.alt) : "without a name"} is stretched: it is ${element.naturalWidth} × ${element.naturalHeight} and drawn at ${element.clientWidth} × ${element.clientHeight}.`,
          );
        }
      }
    }

    // SVG has no scroll size; its own overflow is the drawing's business.
    if (element instanceof HTMLElement) {
      const wide = element.scrollWidth - element.clientWidth > SLACK;
      const tall = element.scrollHeight - element.clientHeight > SLACK;
      if (element.clientWidth > 0 && ((wide && clips(style.overflowX)) || (tall && clips(style.overflowY)))) {
        const inner = cut.some((other) => element.contains(other));
        if (element.textContent?.trim() && (hasOwnText(element) || !inner)) cut.push(element);
      }
      if (wide && scrolls(style.overflowX)) {
        faults.add(
          `${nameOf(element)} is ${element.scrollWidth} px wide in ${element.clientWidth} px: it has to be scrolled sideways.`,
        );
      }
    }

    if (box.right - frame.right > SLACK || frame.left - box.left > SLACK) {
      if (!outside.some((other) => other.contains(element))) outside.push(element);
    }
  }

  // Only the innermost box that cuts: its ancestors are cut because it is.
  for (const element of cut) {
    if (cut.some((other) => other !== element && element.contains(other))) continue;
    faults.add(
      hasOwnText(element)
        ? `The text ${nameOf(element)} is cut off.`
        : `A part of the box reading ${nameOf(element)} is cut off: it holds ${element.scrollWidth} × ${element.scrollHeight} px in ${element.clientWidth} × ${element.clientHeight} px.`,
    );
  }
  for (const element of outside) {
    // What a box between scrolls or clips was said above, or is not seen.
    let parent = element.parentElement;
    while (parent && parent !== root && getComputedStyle(parent).overflowX === "visible") parent = parent.parentElement;
    if (parent !== root && parent !== null) continue;
    faults.add(`${nameOf(element)} reaches ${Math.round(element.getBoundingClientRect().right - frame.right)} px past the blok's right edge.`);
  }

  // Charts: a frame without a single mark in it.
  for (const chart of Array.from(root.querySelectorAll("svg.recharts-surface"))) {
    if (!chart.closest(".recharts-legend-wrapper") && !chart.querySelector("path[d], rect[width], circle")) {
      faults.add("A chart was drawn without any data in it.");
    }
  }

  const all = [...faults];
  return all.length > MAX_FAULTS ? [...all.slice(0, MAX_FAULTS), `… and ${all.length - MAX_FAULTS} more.`] : all;
};
