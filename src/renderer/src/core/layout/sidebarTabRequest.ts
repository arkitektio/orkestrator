import { useTabId } from "@/core/tabs/TabContext";
import { useLatestRef } from "@/core/util/hooks/useLatestRef";
import { useEffect } from "react";

/**
 * Asking a page's sidebar to show one of its tabs, from the page's body (a
 * canvas whose tool reads out in the rail). The rail is a sibling of the body,
 * so each `Sidebars` registers under its app tab, like the sidebar's shortcut
 * does (`pageSidebarToggle.tsx`), and a kept page behind another is not meant.
 */
type Show = (label: string) => boolean;

const registered = new Map<string | null, Show[]>();

/** Called by `Sidebars`. `show` answers whether it has that tab. */
export const useRegisterSidebarTabs = (show: Show): void => {
  const tabId = useTabId();
  const latest = useLatestRef(show);

  useEffect(() => {
    const entry: Show = (label) => latest.current(label);
    registered.set(tabId, [...(registered.get(tabId) ?? []), entry]);
    return () => {
      const rest = (registered.get(tabId) ?? []).filter((other) => other !== entry);
      if (rest.length > 0) registered.set(tabId, rest);
      else registered.delete(tabId);
    };
  }, [tabId, latest]);
};

/**
 * Shows the tab called `label` in the sidebar of `tabId`'s page (null: a page
 * outside any tab). Nothing happens where there is no such tab, or where the
 * user has the sidebar closed: it is not opened for them.
 */
export const showSidebarTab = (tabId: string | null, label: string): boolean =>
  (registered.get(tabId) ?? []).some((show) => show(label));
