import type { Edge, Node } from "@xyflow/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/rekuest/dialogs/AgentSelectionDialog", () => ({ AgentSelectionDialog: () => null }));

import { layoutResolution } from "./ResolutionGraph";

const plain = (id: string, parentId?: string): Node => ({
  id,
  position: { x: 0, y: 0 },
  data: {},
  parentId,
  measured: { width: 200, height: 100 },
});

describe("layoutResolution", () => {
  // root → dependency group (agent group → two implementations) → second group.
  const nodes = [
    plain("root"),
    plain("dep"),
    plain("agent", "dep"),
    plain("impl1", "agent"),
    plain("impl2", "agent"),
    plain("dep2"),
    plain("agent2", "dep2"),
    plain("impl3", "agent2"),
  ];
  const edges: Edge[] = [
    { id: "e1", source: "root", target: "dep" },
    { id: "e2", source: "impl1", target: "dep2" },
  ];

  it("sizes each group round its contents and lays the top level out downwards", () => {
    const laid = new Map(layoutResolution(nodes, edges, "DOWN").map((node) => [node.id, node]));
    // Two implementations side by side, with padding round them.
    expect(laid.get("agent")!.style).toMatchObject({ width: 20 + 200 + 40 + 200 + 20, height: 50 + 100 + 20 });
    // Inside a group, positions are relative to it.
    expect(laid.get("impl1")!.position).toEqual({ x: 20, y: 50 });
    expect(laid.get("impl2")!.position).toEqual({ x: 20 + 200 + 40, y: 50 });
    // The edge out of impl1 is lifted to its dependency group: dep above dep2, root above both.
    expect(laid.get("dep")!.position.y).toBeGreaterThan(laid.get("root")!.position.y);
    expect(laid.get("dep2")!.position.y).toBeGreaterThan(laid.get("dep")!.position.y);
  });

  it("stacks a group's contents in a column when laid out to the right", () => {
    const laid = new Map(layoutResolution(nodes, edges, "RIGHT").map((node) => [node.id, node]));
    expect(laid.get("impl2")!.position).toEqual({ x: 20, y: 50 + 100 + 40 });
    expect(laid.get("dep2")!.position.x).toBeGreaterThan(laid.get("dep")!.position.x);
  });
});
