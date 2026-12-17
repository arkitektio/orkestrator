// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/core/connection/arkitekt/host", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/core/connection/arkitekt/host")>()),
  Arkitekt: { useActiveProfileId: () => "org-a" },
}));
vi.mock("@/core/constants", () => ({ baseName: "" }));

import { type CloseGuard, useTabCloseGuard, useTabHoldsUnsaved } from "./closeGuard";
import { TabIdContext } from "./TabContext";
import { TabsProvider, useActiveTabId, useTabActions, useTabList } from "./TabsProvider";

const Guarded = ({ guard }: { guard: CloseGuard | null }) => {
  useTabCloseGuard(guard);
  return null;
};

/** The first tab's history, read straight: the list does not re-render on a navigation. */
let firstHistory: { location: { pathname: string; search: string } } | null = null;
const path = () => `${firstHistory?.location.pathname}${firstHistory?.location.search}`;

const Marker = ({ tab }: { tab: string }) => <span data-testid="marker">{String(useTabHoldsUnsaved(tab))}</span>;

/** The first tab holds `guard`; a second tab is opened so closing the first leaves one. */
const Probe = ({ guard }: { guard: CloseGuard | null }) => {
  const tabs = useTabList();
  const activeId = useActiveTabId();
  const { open, close, closeOthers } = useTabActions();
  const first = tabs[0]?.id ?? null;
  firstHistory = tabs[0]?.history ?? null;
  return (
    <div>
      <span data-testid="count">{tabs.length}</span>
      {first && <Marker tab={first} />}
      <button onClick={() => tabs[0]?.history.push("/mikro")}>leave-first</button>
      <button onClick={() => tabs[0]?.history.push("?open=a")}>search-first</button>
      <TabIdContext.Provider value={first}>
        <Guarded guard={guard} />
      </TabIdContext.Provider>
      <button onClick={() => open("/kraph")}>open-kraph</button>
      <button onClick={() => first && close(first)}>close-first</button>
      <button onClick={() => closeOthers(activeId)}>close-others</button>
    </div>
  );
};

const renderWith = (guard: CloseGuard | null) =>
  render(
    <TabsProvider>
      <Probe guard={guard} />
    </TabsProvider>,
  );

const count = () => screen.getByTestId("count").textContent;

describe("tab close guards", () => {
  beforeEach(() => {
    localStorage.clear();
    // The active tab's location is mirrored into the hash, and a new provider boots from it.
    window.history.replaceState(null, "", "#/");
  });
  afterEach(() => cleanup());

  it("closes a tab with nothing unsaved at once", async () => {
    renderWith(null);
    await userEvent.click(screen.getByText("open-kraph"));
    await userEvent.click(screen.getByText("close-first"));
    expect(count()).toBe("1");
    expect(screen.queryByText("Unsaved changes")).toBeNull();
  });

  it("asks before closing unsaved work, and keeps the tab when told to", async () => {
    renderWith({ description: "2 things are not saved." });
    await userEvent.click(screen.getByText("open-kraph"));
    await userEvent.click(screen.getByText("close-first"));
    expect(await screen.findByText("Unsaved changes")).toBeInTheDocument();
    expect(screen.getByText(/2 things are not saved\. Closing throws them away\./)).toBeInTheDocument();
    // No save offered by the page, none on the dialog.
    expect(screen.queryByText("Save and close")).toBeNull();

    await userEvent.click(screen.getByText("Keep open"));
    expect(count()).toBe("2");
  });

  it("closes without saving on request, telling the page to drop its work", async () => {
    const discard = vi.fn();
    renderWith({ description: "Unsaved.", discard });
    await userEvent.click(screen.getByText("open-kraph"));
    await userEvent.click(screen.getByText("close-first"));
    await userEvent.click(await screen.findByText("Close without saving"));
    expect(discard).toHaveBeenCalled();
    expect(count()).toBe("1");
  });

  it("saves and closes, and stays open when the save fails", async () => {
    const save = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    renderWith({ description: "Unsaved.", save });
    await userEvent.click(screen.getByText("open-kraph"));
    await userEvent.click(screen.getByText("close-first"));
    await userEvent.click(await screen.findByText("Save and close"));
    expect(count()).toBe("2");
    await userEvent.click(screen.getByText("Save and close"));
    await waitFor(() => expect(count()).toBe("1"));
  });

  it("guards Close others too", async () => {
    renderWith({ description: "Unsaved." });
    await userEvent.click(screen.getByText("open-kraph"));
    await userEvent.click(screen.getByText("close-others"));
    expect(await screen.findByText("Unsaved changes")).toBeInTheDocument();
  });

  it("saves by itself on close with auto-save, and asks only when that fails", async () => {
    const save = vi.fn().mockResolvedValueOnce(true);
    renderWith({ description: "Unsaved.", save, autoSave: true });
    await userEvent.click(screen.getByText("open-kraph"));
    await userEvent.click(screen.getByText("close-first"));
    await waitFor(() => expect(count()).toBe("1"));
    expect(save).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Unsaved changes")).toBeNull();
  });

  it("asks when an auto-save on close fails", async () => {
    renderWith({ description: "Unsaved.", save: vi.fn().mockResolvedValue(false), autoSave: true });
    await userEvent.click(screen.getByText("open-kraph"));
    await userEvent.click(screen.getByText("close-first"));
    expect(await screen.findByText("Unsaved changes")).toBeInTheDocument();
    expect(count()).toBe("2");
  });

  it("holds the window open while anything is unsaved", () => {
    renderWith({ description: "Unsaved." });
    const event = new Event("beforeunload", { cancelable: true });
    act(() => void window.dispatchEvent(event));
    expect(event.defaultPrevented).toBe(true);
  });

  it("marks the tab while its page holds unsaved work", () => {
    renderWith({ description: "Unsaved." });
    expect(screen.getByTestId("marker").textContent).toBe("true");
    cleanup();
    renderWith(null);
    expect(screen.getByTestId("marker").textContent).toBe("false");
  });

  it("asks before the tab leaves its page, and stays when told to", async () => {
    renderWith({ description: "Unsaved." });
    const before = path();
    await userEvent.click(screen.getByText("leave-first"));
    expect(await screen.findByText(/Leaving the page throws them away\./)).toBeInTheDocument();
    await userEvent.click(screen.getByText("Stay"));
    expect(path()).toBe(before);
  });

  it("leaves without saving on request, telling the page to drop its work", async () => {
    const discard = vi.fn();
    renderWith({ description: "Unsaved.", discard });
    await userEvent.click(screen.getByText("leave-first"));
    await userEvent.click(await screen.findByText("Leave without saving"));
    expect(discard).toHaveBeenCalled();
    await waitFor(() => expect(path()).toBe("/mikro"));
  });

  it("lets the page change its own search without asking", async () => {
    renderWith({ description: "Unsaved." });
    await userEvent.click(screen.getByText("search-first"));
    expect(screen.queryByText("Unsaved changes")).toBeNull();
    expect(path()).toMatch(/\?open=a$/);
  });

  it("navigates freely with nothing unsaved", async () => {
    renderWith(null);
    await userEvent.click(screen.getByText("leave-first"));
    expect(screen.queryByText("Unsaved changes")).toBeNull();
    expect(path()).toBe("/mikro");
  });
});
