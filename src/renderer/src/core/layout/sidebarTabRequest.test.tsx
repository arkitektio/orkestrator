// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TabIdContext } from "@/core/tabs/TabContext";
import { Sidebars } from "./Sidebars";
import { showSidebarTab } from "./sidebarTabRequest";

const Rail = ({ tab }: { tab: string }) => (
  <TabIdContext.Provider value={tab}>
    <Sidebars sidebarKey={tab}>
      <Sidebars.Tab label="Layers">{tab} layers</Sidebars.Tab>
      <Sidebars.Tab label="Inspect">{tab} inspect</Sidebars.Tab>
    </Sidebars>
  </TabIdContext.Provider>
);

describe("showSidebarTab", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal("ResizeObserver", vi.fn(function () {
      return { observe: vi.fn(), unobserve: vi.fn(), disconnect: vi.fn() };
    }));
  });
  afterEach(cleanup);

  it("switches the rail of that page only", () => {
    render(<><Rail tab="a" /><Rail tab="b" /></>);
    act(() => void showSidebarTab("a", "Inspect"));
    expect(screen.queryByText("a inspect")).toBeTruthy();
    expect(screen.queryByText("b layers")).toBeTruthy();
  });

  it("leaves a rail without that tab, and a closed one, alone", () => {
    const { unmount } = render(<Rail tab="a" />);
    expect(showSidebarTab("a", "Chat")).toBe(false);
    expect(screen.queryByText("a layers")).toBeTruthy();
    unmount();
    expect(showSidebarTab("a", "Inspect")).toBe(false);
  });
});
