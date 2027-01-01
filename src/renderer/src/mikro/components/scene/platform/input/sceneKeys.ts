/**
 * Whose a key press is when several scenes are mounted: a split, two bloks on
 * one page, a warm tab (a scene opts out of the freeze, so its listeners stay
 * attached while it is hidden). Every scene listens on `window`, so each asks
 * here before acting, or Backspace deletes shapes in a scene nobody looks at.
 *
 * The keys are the viewport's that was pressed last, among those on screen.
 * Read off the DOM at key time: a hidden tab is `display: none`, and the quad's
 * four viewports sit in one marked frame and answer as one.
 */
export const VIEWPORT_ATTRIBUTE = "data-scene-viewport";
const SELECTOR = `[${VIEWPORT_ATTRIBUTE}]`;

const frameOf = (element: Element | null): Element | null => {
  let frame = element?.closest(SELECTOR) ?? null;
  for (let above = frame; above; above = above.parentElement?.closest(SELECTOR) ?? null) frame = above;
  return frame;
};

const onScreen = (element: Element) => element.getClientRects().length > 0;

let pressed: WeakRef<Element> | null = null;

/** A press landed on `target`: if it is in a viewport, that one has the keys. */
export const noteViewportPress = (target: EventTarget | null): void => {
  const frame = target instanceof Element ? frameOf(target) : null;
  if (frame) pressed = new WeakRef(frame);
};

/** Whether keys go to the viewport `element` is in. */
export const viewportHasKeys = (element: Element | null): boolean => {
  const own = frameOf(element);
  if (!own) return true; // Not in a viewport: there is no other to tell it from.
  if (!onScreen(own)) return false;
  const last = pressed?.deref();
  if (last?.isConnected && onScreen(last)) return last === own;
  return [...document.querySelectorAll(SELECTOR)].find(onScreen) === own;
};

/** Whether the pointer is over the viewport `element` is in, whichever has the keys. */
export const viewportHovered = (element: Element | null): boolean => frameOf(element)?.matches(":hover") ?? false;
