// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import type { ReactNode } from "react";
import { Router } from "react-router-dom";
import { createMemoryHistory } from "@remix-run/router";
import { afterEach, describe, expect, it } from "vitest";

import { TabIdContext } from "./TabContext";
import { createTabHistory } from "./tabHistory";
import { clearEntryMemory, useEntryMemory, useEntryState } from "./entryMemory";

afterEach(() => {
  cleanup();
  clearEntryMemory();
});

/** Records what the hook returned at each render. */
const Probe = ({ scope, seen }: { scope: string | null; seen: Array<Record<string, unknown> | null> }) => {
  seen.push(useEntryMemory(scope));
  return null;
};

type AnyHistory = Pick<ReturnType<typeof createMemoryHistory>, "location" | "push" | "go" | "replace" | "createHref" | "encodeLocation">;

const inTab = (tabId: string | null, history: AnyHistory, children: ReactNode) => (
  <TabIdContext.Provider value={tabId}>
    <Router location={history.location} navigator={history}>
      {children}
    </Router>
  </TabIdContext.Provider>
);

describe("useEntryMemory", () => {
  it("gives each history entry its own record, and the same one again on Back", () => {
    const history = createMemoryHistory({ initialEntries: ["/a"], v5Compat: true });
    const seen: Array<Record<string, unknown> | null> = [];
    const view = render(inTab("t1", history, <Probe scope="s" seen={seen} />));
    const first = seen.at(-1)!;
    first.value = 1;

    act(() => history.push("/b"));
    view.rerender(inTab("t1", history, <Probe scope="s" seen={seen} />));
    const second = seen.at(-1)!;
    expect(second).not.toBe(first);
    expect(second.value).toBeUndefined();

    act(() => history.go(-1));
    view.rerender(inTab("t1", history, <Probe scope="s" seen={seen} />));
    expect(seen.at(-1)).toBe(first);
    expect(seen.at(-1)!.value).toBe(1);
  });

  it("finds the entry again through a tab's own history, also one restored from storage", () => {
    const history = createTabHistory({
      entries: [
        { pathname: "/a", search: "", hash: "" },
        { pathname: "/b", search: "", hash: "" },
      ],
      index: 1,
    });
    const seen: Array<Record<string, unknown> | null> = [];
    const view = render(inTab("t1", history, <Probe scope="s" seen={seen} />));
    const onB = seen.at(-1)!;
    onB.value = "b";

    act(() => history.go(-1));
    view.rerender(inTab("t1", history, <Probe scope="s" seen={seen} />));
    const onA = seen.at(-1)!;
    expect(onA).not.toBe(onB);
    onA.value = "a";

    act(() => history.go(1));
    view.rerender(inTab("t1", history, <Probe scope="s" seen={seen} />));
    expect(seen.at(-1)!.value).toBe("b");
    act(() => history.go(-1));
    view.rerender(inTab("t1", history, <Probe scope="s" seen={seen} />));
    expect(seen.at(-1)!.value).toBe("a");
  });

  it("keeps scopes and tabs apart", () => {
    const history = createMemoryHistory({ initialEntries: ["/a"], v5Compat: true });
    const seen: Array<Record<string, unknown> | null> = [];
    render(
      <>
        {inTab("t1", history, <Probe scope="one" seen={seen} />)}
        {inTab("t1", history, <Probe scope="two" seen={seen} />)}
        {inTab("t2", history, <Probe scope="one" seen={seen} />)}
      </>,
    );
    expect(new Set(seen).size).toBe(3);
  });

  it("keeps nothing for a null scope", () => {
    const history = createMemoryHistory({ initialEntries: ["/a"], v5Compat: true });
    const seen: Array<Record<string, unknown> | null> = [];
    render(inTab("t1", history, <Probe scope={null} seen={seen} />));
    expect(seen).toEqual([null]);
  });

  it("keeps nothing outside a tab", () => {
    const history = createMemoryHistory({ initialEntries: ["/a"], v5Compat: true });
    const seen: Array<Record<string, unknown> | null> = [];
    render(inTab(null, history, <Probe scope="s" seen={seen} />));
    render(<Probe scope="s" seen={seen} />);
    expect(seen).toEqual([null, null]);
  });
});

const Counter = ({ scope }: { scope: string | null }) => {
  const [count, setCount] = useEntryState(scope, 0);
  return (
    <button type="button" onClick={() => setCount(count + 1)}>
      {String(count)}
    </button>
  );
};

describe("useEntryState", () => {
  it("starts a remounted page from what its entry held, and a new entry from scratch", () => {
    const history = createMemoryHistory({ initialEntries: ["/a"], v5Compat: true });
    const first = render(inTab("t1", history, <Counter scope="c" />));
    act(() => first.getByRole("button").click());
    act(() => first.getByRole("button").click());
    first.unmount();

    // Back to the same entry: it was left at 2.
    const again = render(inTab("t1", history, <Counter scope="c" />));
    expect(again.getByRole("button").textContent).toBe("2");
    again.unmount();

    // A new entry (the page reached anew): nothing kept.
    act(() => history.push("/a"));
    const fresh = render(inTab("t1", history, <Counter scope="c" />));
    expect(fresh.getByRole("button").textContent).toBe("0");
  });
});
