// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation, useNavigate } from "react-router-dom";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { LineageEdgeKind, LineageNodeKind, TransformKind, ValueRelation } from "@/mikro/api/graphql";
import { TooltipProvider } from "@/core/ui/tooltip";
import type { LineageAnswer, LineageEdgeData, LineageNodeData } from "./lineageGraph";

const query = vi.fn();
vi.mock("@/mikro/api/funcs", async (original) => ({ ...(await original<object>()), useMikro: () => ({ query }) }));
vi.mock("@/core/smart/display/StructureDisplay", () => ({ StructureDisplay: ({ id }: { id: string }) => <span>display {id}</span> }));
// Every node is drawn whatever the canvas measures (jsdom measures nothing).
vi.mock("@xyflow/react", async (original) => {
  const flow = await original<typeof import("@xyflow/react")>();
  return { ...flow, ReactFlow: (props: object) => <flow.ReactFlow {...props} onlyRenderVisibleElements={false} /> };
});
import { LineageFlow } from "./LineageFlow";

// Network collections have no smart object: plain tiles, no provider needed.
const node = (id: string, depth: number, more: Partial<LineageNodeData> = {}): LineageNodeData => ({
  key: `n:${id}`,
  kind: LineageNodeKind.NetworkCollection,
  id,
  name: `Data ${id}`,
  depth,
  hasMoreUp: false,
  hasMoreDown: false,
  lensCount: 0,
  lenses: [],
  axes: [],
  levels: 0,
  restsOnJudged: false,
  steps: [],
  app: { identifier: "openuc", version: "1", clientId: "c" },
  creator: null,
  ...more,
});
const edge = (source: string, target: string, valueRelation: ValueRelation): LineageEdgeData => ({
  key: `${source}>${target}`,
  kind: LineageEdgeKind.Derivation,
  source: `n:${source}`,
  target: `n:${target}`,
  taskId: "7",
  transformationKind: TransformKind.Identity,
  valueRelation,
  primary: true,
  sourceLens: null,
  action: { id: "1", hash: "h", name: "Segment cells" },
});

const first: LineageAnswer = {
  root: "n:1",
  truncated: false,
  nodes: [node("1", 0), node("2", 1, { hasMoreDown: true })],
  edges: [edge("1", "2", ValueRelation.Categorized)],
};
const second: LineageAnswer = {
  root: "n:2",
  truncated: false,
  nodes: [node("2", 0), node("1", -1), node("3", 1)],
  edges: [edge("1", "2", ValueRelation.Categorized), edge("2", "3", ValueRelation.Measured)],
};

const Url = () => {
  const { search } = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <output data-testid="url">{decodeURIComponent(search)}</output>
      <button onClick={() => navigate(-1)}>go back</button>
    </>
  );
};
const open = (search = "") =>
  render(
    <MemoryRouter initialEntries={[`/mikro/lineage/x/1${search}`]}>
      <TooltipProvider>
        <LineageFlow answer={first} />
        <Url />
      </TooltipProvider>
    </MemoryRouter>,
  );

beforeAll(() => {
  // Reduced motion: layouts land at once. (jsdom's frame clock is not `performance.now()`'s, so a tween never ends on time.)
  window.matchMedia = ((media: string) => ({ media, matches: media.includes("reduce"), addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
  // React Flow draws an edge only once it has measured both tiles.
  globalThis.ResizeObserver = class {
    constructor(private readonly report: ResizeObserverCallback) {}
    observe(target: Element) {
      setTimeout(() => this.report([{ target } as ResizeObserverEntry], this as unknown as ResizeObserver));
    }
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  globalThis.DOMMatrixReadOnly ??= class {
    m22 = 1;
  } as unknown as typeof DOMMatrixReadOnly;
  Object.defineProperties(HTMLElement.prototype, {
    offsetWidth: { configurable: true, get: () => 200 },
    offsetHeight: { configurable: true, get: () => 50 },
  });
  query.mockResolvedValue({ data: { lineage: second } });
});

describe("LineageFlow", () => {
  it("says the kind of derivation on the line, and the function and app below it", async () => {
    open();
    expect(await screen.findByText("Labelled")).toBeTruthy();
    expect(screen.getByText("Segment cells")).toBeTruthy();
    expect(screen.getByText("openuc")).toBeTruthy();
  });

  it("keeps an unfold in the URL, and Back undoes it", async () => {
    open();
    fireEvent.click(await screen.findByText("Data 2"));
    expect(await screen.findByText("Data 3")).toBeTruthy();
    expect(screen.getByTestId("url").textContent).toBe("?open=n:1,n:2");
    act(() => screen.getByText("go back").click());
    await waitFor(() => expect(screen.queryByText("Data 3")).toBeNull());
    expect(screen.getByTestId("url").textContent).toBe("");
  });

  it("opens a link to an unfolded, grouped picture as it was", async () => {
    open("?open=n:1,n:2&group=kind");
    expect(await screen.findByText("Data 3")).toBeTruthy();
    // The legend: one entry per kind, with how many lines it holds.
    expect(screen.getByRole("button", { name: "Labelled 1" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Measured 1" })).toBeTruthy();
  });

  it("lets the other lines and tiles step back from the group pointed at", async () => {
    open("?open=n:1,n:2&group=kind");
    await screen.findByText("Data 3");
    fireEvent.mouseEnter(screen.getByRole("button", { name: "Measured 1" }));
    const tile = (name: string) => screen.getByText(name).closest<HTMLElement>(".react-flow__node")!;
    await waitFor(() => expect(tile("Data 1").style.opacity).toBe("0.2"));
    expect(tile("Data 2").style.opacity).not.toBe("0.2");
    expect(tile("Data 3").style.opacity).not.toBe("0.2");
  });

  it("draws the derivations as edges, and opens one on a click", async () => {
    const { container } = open();
    await screen.findByText("Labelled");
    const line = await waitFor(() => {
      const found = container.querySelectorAll(".react-flow__edge");
      expect(found).toHaveLength(1);
      return found[0];
    });
    fireEvent.click(line);
    const details = await screen.findByTestId("lineage-step-details");
    expect(details.textContent).toContain("The values became labels or classes.");
    // Under the line's own word, not in a panel of its own.
    expect(details.closest(".react-flow__node")?.textContent).toContain("Labelled");
  });

  it("unfolds a clicked tile in place, with what made it and what to do with it", async () => {
    open();
    fireEvent.click(await screen.findByText("Data 2"));
    const details = await screen.findByTestId("lineage-tile-details");
    const tile = details.closest<HTMLElement>(".react-flow__node")!;
    expect(tile.textContent).toContain("Data 2");
    expect(details.textContent).toContain("Made with");
    expect(details.textContent).toContain("openuc");
    // A click in the details is not a click on the tile: it stays unfolded.
    await screen.findByText("Data 3");
    fireEvent.click(details);
    expect(screen.getByTestId("url").textContent).toBe("?open=n:1,n:2");
    // Not the root: it can become one.
    expect(screen.getByRole("button", { name: "Lineage from here" })).toBeTruthy();
  });
});
