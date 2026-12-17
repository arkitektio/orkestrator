// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import { useRef, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { type ExplorableGraph, parseUnfolded, rootUnfolded, serializeUnfolded, type Unfolded } from "./explore";
import { useExploration } from "./useExploration";

/** root → a → b → c, loaded one step down at a time. */
const CHILD: Record<string, string> = { root: "a", a: "b", b: "c" };

const useCanvas = (kept: boolean, start: string | null, load: (key: string) => void) => {
  // What the page's URL holds, and every entry pushed onto it.
  const [open, setOpen] = useState<string | null>(start);
  const pushed = useRef<(string | null)[]>([]);
  const value = useRef<{ raw: string | null; parsed: Unfolded | null }>({ raw: null, parsed: null });
  if (value.current.raw !== open) value.current = { raw: open, parsed: open === null ? null : parseUnfolded(open) };

  const [graph, setGraph] = useState<ExplorableGraph>({
    root: "root",
    nodes: { root: {}, a: {} },
    edges: { "root>a": { source: "root", target: "a" } },
  });
  const onScreen = useRef(new Map<string, { x: number; y: number }>());
  const exploration = useExploration({
    graph,
    onScreen,
    initialUnfolded: () => rootUnfolded("root"),
    walkState: (key, direction) => (direction === "down" && CHILD[key] && !(CHILD[key] in graph.nodes) ? "more" : null),
    load: async (key) => {
      load(key);
      const child = CHILD[key];
      setGraph((g) => ({
        ...g,
        nodes: { ...g.nodes, [child]: {} },
        edges: { ...g.edges, [`${key}>${child}`]: { source: key, target: child } },
      }));
    },
    errorTitle: "failed",
    kept: kept
      ? {
          value: value.current.parsed,
          onChange: (next) => {
            const raw = next && serializeUnfolded(next);
            pushed.current.push(raw);
            setOpen(raw);
          },
        }
      : undefined,
  });
  return { exploration, pushed, setOpen };
};

const drawn = (hook: { current: ReturnType<typeof useCanvas> }) => Object.keys(hook.current.exploration.picture.nodes);

describe("useExploration, kept in the URL", () => {
  it("loads a kept picture back in, node by node", async () => {
    const load = vi.fn();
    const { result } = renderHook(() => useCanvas(true, "root,a,b.down", load));
    await waitFor(() => expect(drawn(result)).toEqual(["root", "a", "b", "c"]));
    expect(load.mock.calls.map(([key]) => key)).toEqual(["a", "b"]);
    expect(result.current.pushed.current).toEqual([]);
  });

  it("writes one step per click, and follows the URL back without asking again", async () => {
    const load = vi.fn();
    const { result } = renderHook(() => useCanvas(true, null, load));
    expect(drawn(result)).toEqual(["root", "a"]);

    await act(async () => result.current.exploration.toggleNode("a"));
    expect(drawn(result)).toEqual(["root", "a", "b"]);
    expect(result.current.pushed.current).toEqual(["root,a"]);

    act(() => result.current.setOpen(null));
    expect(drawn(result)).toEqual(["root", "a"]);
    act(() => result.current.setOpen("root,a"));
    expect(drawn(result)).toEqual(["root", "a", "b"]);
    expect(load).toHaveBeenCalledTimes(1);

    // Folding back to the start is no parameter at all.
    act(() => result.current.exploration.foldAll());
    expect(result.current.pushed.current.at(-1)).toBeNull();
  });

  it("frames what is loaded back in, but never after a click", async () => {
    const fitView = vi.fn();
    const { result } = renderHook(() => useCanvas(true, "root,a", vi.fn()));
    act(() => result.current.exploration.settle({ fitView }));
    await waitFor(() => expect(drawn(result)).toContain("b"));
    act(() => result.current.exploration.settle({ fitView }));
    expect(fitView).toHaveBeenCalledTimes(2);

    await act(async () => result.current.exploration.toggleNode("b"));
    expect(drawn(result)).toContain("c");
    act(() => result.current.exploration.settle({ fitView }));
    expect(fitView).toHaveBeenCalledTimes(2);
  });

  it("keeps it itself where the canvas names no place for it", async () => {
    const { result } = renderHook(() => useCanvas(false, null, vi.fn()));
    await act(async () => result.current.exploration.toggleNode("a"));
    expect(drawn(result)).toEqual(["root", "a", "b"]);
    expect(result.current.pushed.current).toEqual([]);
  });
});

describe("unfolded, as a URL holds it", () => {
  it("comes back as it was, nothing unfolded included", () => {
    const unfolded: Unfolded = { "dataset:1": { up: true, down: true }, "file:2": { down: true }, "dataset:3": { up: true } };
    expect(serializeUnfolded(unfolded)).toBe("dataset:1,file:2.down,dataset:3.up");
    expect(parseUnfolded(serializeUnfolded(unfolded))).toEqual(unfolded);
    expect(parseUnfolded(serializeUnfolded({}))).toEqual({});
  });
});
