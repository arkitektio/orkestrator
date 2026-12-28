// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { brightfield, confocal, graph, widefield } from "./lightPath.fixtures";
import { fromGraph } from "./lightPathModel";
import { LightPathSchematic } from "./LightPathSchematic";

vi.stubGlobal("ResizeObserver", class { observe = vi.fn(); unobserve = vi.fn(); disconnect = vi.fn(); });
afterEach(cleanup);

describe("LightPathSchematic", () => {
  it.each([
    ["widefield", widefield],
    ["confocal", confocal],
    ["brightfield", brightfield],
  ])("draws every element and beam of %s", (_name, fixture) => {
    const { container } = render(<LightPathSchematic path={fromGraph(fixture)} />);
    expect(container.querySelectorAll("[data-element]")).toHaveLength(fixture.elements.length);
    expect(container.querySelectorAll("[data-beam]")).toHaveLength(fixture.edges.length);
    for (const element of fixture.elements) expect(container.textContent).toContain(element.label);
  });

  it("colours a beam with a stated wavelength and dashes one without", () => {
    const { container } = render(<LightPathSchematic path={fromGraph(widefield)} />);
    const strokes = [...container.querySelectorAll("[data-beam] path:last-child")];
    expect(strokes.some((path) => path.getAttribute("stroke")?.startsWith("rgb("))).toBe(true);
    const plain = render(<LightPathSchematic path={fromGraph(brightfield)} />).container;
    for (const path of plain.querySelectorAll("[data-beam] path:last-child")) {
      expect(path.getAttribute("stroke-dasharray")).toBe("3 3");
    }
  });

  it("draws light of another moment faintly", () => {
    const path = fromGraph(widefield);
    const [first] = path.elements;
    const { container } = render(
      <LightPathSchematic
        path={{
          elements: path.elements.map((one) => (one === first ? { ...one, when: "before" } : one)),
          edges: path.edges.map((one) => (one.from === first.id ? { ...one, when: "before" } : one)),
        }}
      />,
    );
    expect(container.querySelectorAll("[data-element][data-faint]")).toHaveLength(1);
    expect(container.querySelectorAll("[data-beam][data-faint]")).toHaveLength(1);
  });

  it("opens the 3D view from the picture and from its button", () => {
    const onExpand = vi.fn();
    const { container, getByRole } = render(<LightPathSchematic path={fromGraph(widefield)} onExpand={onExpand} />);
    getByRole("button", { name: "Open the light path in 3D" }).click();
    (container.querySelector("[data-lightpath]") as HTMLElement).click();
    expect(onExpand).toHaveBeenCalledTimes(2);
  });

  it("leads from an element's hover card to the part it is, and not to the 3D view", async () => {
    const onExpand = vi.fn();
    const path = fromGraph(widefield);
    const [first] = path.elements;
    const hover = async (part: string | null) => {
      const elements = [{ ...first, part }];
      const { container } = render(
        <MemoryRouter>
          <LightPathSchematic path={{ elements, edges: [] }} onExpand={onExpand} />
        </MemoryRouter>,
      );
      fireEvent.pointerMove(container.querySelector("[data-slot=tooltip-trigger]")!, { pointerType: "mouse" });
      await screen.findByRole("tooltip");
    };
    await hover("7");
    const link = screen.getByRole("link", { name: "Open part" });
    expect(link.getAttribute("href")).toMatch(/parts\/7$/);
    fireEvent.click(link);
    expect(onExpand).not.toHaveBeenCalled();
    cleanup();
    await hover(null);
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("offers real placement only where every part has a pose", () => {
    const placed = fromGraph(widefield);
    const posed = {
      ...placed,
      elements: placed.elements.map((element, x) => ({ ...element, pose: { position: { x, y: 0, z: 0 } } })),
    };
    expect(render(<LightPathSchematic path={placed} />).queryByRole("button", { name: /really stood/ })).toBeNull();
    const { container, getAllByRole } = render(<LightPathSchematic path={posed} />);
    expect(container.querySelector("[data-ghost]")!.childElementCount).toBeGreaterThan(0);
    fireEvent.click(getAllByRole("button", { name: /really stood/ })[0]);
    expect(container.querySelector("[data-ghost]")!.childElementCount).toBe(0);
  });

  it("says so when the graph is empty", () => {
    const { container } = render(<LightPathSchematic path={fromGraph(graph([], []))} />);
    expect(container.textContent).toBe("no elements recorded");
  });
});
