import { useEffect } from "react";

import { useEntryMemory } from "./entryMemory";

/** How long a page may take to grow tall enough for the kept offset (its queries resolving). */
const RESTORE_WITHIN_MS = 2_000;

/**
 * Keeps how far `element` is scrolled per history entry (`useEntryMemory`), and
 * scrolls back there when the page is mounted again (Back, Forward).
 *
 * The page is usually shorter than it was when it mounts (its content still
 * loading), so the offset is applied as soon as the content is tall enough,
 * for a short while: until it fits, the user scrolls, or the time is up.
 *
 * Takes the element (a callback ref's state), not a ref object, so a scroller
 * that is swapped for another is followed.
 */
export const useEntryScroll = (element: HTMLElement | null, scope = "page-scroll") => {
  const memory = useEntryMemory(scope);

  useEffect(() => {
    if (!element || !memory) return;

    const kept = typeof memory.top === "number" ? memory.top : 0;
    let restoring = kept > 0;
    let frame: number | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const stopRestoring = () => {
      restoring = false;
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
      if (timer !== null) clearTimeout(timer);
      timer = null;
    };

    const tryRestore = () => {
      if (!restoring) return;
      // Short of the offset: scroll as far as it goes now and wait for more content.
      element.scrollTop = kept;
      if (element.scrollHeight - element.clientHeight >= kept) stopRestoring();
      // Checked every frame: the scroller keeps its height while its content
      // grows (or a loader is swapped for it), so no resize would tell us.
      else frame = requestAnimationFrame(tryRestore);
    };

    const onScroll = () => {
      // Our own restoring scroll is not the user's.
      if (restoring && Math.abs(element.scrollTop - Math.min(kept, element.scrollHeight - element.clientHeight)) <= 1) return;
      stopRestoring();
      memory.top = element.scrollTop;
    };

    // The user taking over ends restoring, even before their first scroll lands.
    const onUserInput = () => stopRestoring();

    if (restoring) {
      tryRestore();
      if (restoring) timer = setTimeout(stopRestoring, RESTORE_WITHIN_MS);
    }

    element.addEventListener("scroll", onScroll, { passive: true });
    element.addEventListener("wheel", onUserInput, { passive: true });
    element.addEventListener("touchstart", onUserInput, { passive: true });
    element.addEventListener("keydown", onUserInput);
    return () => {
      stopRestoring();
      element.removeEventListener("scroll", onScroll);
      element.removeEventListener("wheel", onUserInput);
      element.removeEventListener("touchstart", onUserInput);
      element.removeEventListener("keydown", onUserInput);
    };
  }, [element, memory]);
};
