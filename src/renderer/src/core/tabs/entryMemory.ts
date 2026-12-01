import { useCallback, useContext, useMemo, useState } from "react";
import { UNSAFE_LocationContext } from "react-router-dom";

import { useTabId } from "./TabContext";

/**
 * What a page held when it was left, kept per history ENTRY of a tab, so Back
 * and Forward show it as it was: the values a blok's locals had, the tab its
 * `Tabs` was on, how far the page was scrolled.
 *
 * A route change unmounts the page and Back mounts a new one; a page that
 * wants to come back as it was keeps what it needs in the record this hook
 * gives it, and reads it again when it mounts. The record is the same object
 * for as long as the entry lives here, so a page may write into it at any
 * time (on every change, or when it unmounts).
 *
 * Keyed by (tab, the entry's `location.key`, scope). The memory history keeps
 * one key per entry for as long as the tab is open, so Back to an entry finds
 * that entry's record, not the latest one. In memory only: a reload, a tab
 * that went cold and came back with a rebuilt history, or another window
 * starts empty. Durable "remember my input" is a blok's `persist`, not this.
 *
 * Bounded: the least recently used records go first.
 */
const MAX_RECORDS = 400;

const records = new Map<string, Record<string, unknown>>();

const recordFor = (id: string): Record<string, unknown> => {
  const found = records.get(id);
  if (found) {
    // Most recently used last, so the first key is the one to drop.
    records.delete(id);
    records.set(id, found);
    return found;
  }
  const made: Record<string, unknown> = {};
  records.set(id, made);
  while (records.size > MAX_RECORDS) {
    const oldest = records.keys().next().value;
    if (oldest === undefined) break;
    records.delete(oldest);
  }
  return made;
};

/**
 * The record this history entry keeps for `scope` (a blok's id, `page-scroll`),
 * or null outside a tab (an offscreen root, a detached window): there is no
 * entry to keep it for. A null scope keeps nothing (a caller that cannot tell
 * its instances apart).
 */
export const useEntryMemory = (scope: string | null): Record<string, unknown> | null => {
  const tabId = useTabId();
  // Read, not `useLocation()`: a blok may also render where there is no router.
  const key = useContext(UNSAFE_LocationContext)?.location?.key;
  return useMemo(
    () => (tabId && key && scope !== null ? recordFor(JSON.stringify([tabId, key, scope])) : null),
    [tabId, key, scope],
  );
};

/**
 * `useState`, kept per history entry: a page mounted again by Back starts
 * from what this entry last held, a new entry (the page reached anew) from
 * `initial`. Outside a tab, or with a null scope, it is plain `useState`.
 */
export const useEntryState = <T,>(scope: string | null, initial: T | (() => T)) => {
  const memory = useEntryMemory(scope);
  const [value, setValue] = useState<T>(() =>
    memory && "value" in memory ? (memory.value as T) : initial instanceof Function ? initial() : initial,
  );
  const set = useCallback(
    (next: T) => {
      if (memory) memory.value = next;
      setValue(next);
    },
    [memory],
  );
  return [value, set] as const;
};

/** Forgets every record (tests). */
export const clearEntryMemory = () => records.clear();
