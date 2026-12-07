/**
 * Where a drag-to-select box (marquee) may start.
 *
 * A marquee starts on the empty background of a region: an element marked
 * `data-enableselect="true"` (every non-overlay page's scroller, see
 * `PageLayout`, plus any surface that opts in). Everything a press inside a
 * region could mean something else for refuses it: cards (they are drag
 * sources), controls, canvases, anything under `data-disableselect`, and
 * text, so dragging across prose still selects the text.
 */

export const MARQUEE_REGION_SELECTOR = '[data-enableselect="true"]';

const REFUSE_SELECTOR = [
  "[data-disableselect]",
  "[data-selectable]",
  "[data-object]",
  "a",
  "button",
  "input",
  "textarea",
  "select",
  "label",
  "summary",
  "canvas",
  "video",
  "iframe",
  '[draggable="true"]',
  "[contenteditable]:not([contenteditable='false'])",
  ".react-flow",
  '[role="button"]',
  '[role="link"]',
  '[role="slider"]',
  '[role="menuitem"]',
  '[role="tab"]',
  '[role="textbox"]',
  '[role="checkbox"]',
  '[role="switch"]',
  '[role="option"]',
  '[role="separator"]',
].join(",");

/** The element has a text node of its own with something visible in it. */
const holdsOwnText = (el: Element): boolean => {
  for (const node of Array.from(el.childNodes)) {
    if (node.nodeType === 3 && node.textContent && node.textContent.trim()) {
      return true;
    }
  }
  return false;
};

/**
 * The region a press on `target` starts a marquee in, or `null` when it must
 * not start one.
 */
export const marqueeRegionFor = (
  target: EventTarget | null,
): HTMLElement | null => {
  if (!(target instanceof Element)) {
    return null;
  }
  if (holdsOwnText(target)) {
    return null;
  }

  let el: Element | null = target;
  while (el) {
    if (el.matches(REFUSE_SELECTOR)) {
      return null;
    }
    if (el.matches(MARQUEE_REGION_SELECTOR)) {
      return el as HTMLElement;
    }
    el = el.parentElement;
  }
  return null;
};

/**
 * The element whose scrolling moves the region's content: the region itself
 * when it scrolls (a page's scroller is the region), else its nearest
 * scrolling ancestor, else the document's scrolling element.
 */
export const scrollContainerFor = (region: HTMLElement): HTMLElement => {
  let el: HTMLElement | null = region;
  while (el) {
    const { overflowY, overflowX } = getComputedStyle(el);
    if (/(auto|scroll|overlay)/.test(`${overflowY} ${overflowX}`)) {
      return el;
    }
    el = el.parentElement;
  }
  return (document.scrollingElement as HTMLElement | null) ?? document.documentElement;
};
