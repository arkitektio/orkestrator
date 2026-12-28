// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";

const entry = (objectId: number) => ({
  ordinal: objectId,
  objectId,
  vertexCount: 3,
  indexCount: 3,
  bboxMin: [0, 0, 0],
  bboxMax: [1, 1, 1],
});
const objects = Array.from({ length: 500 }, (_, i) => entry(1000 - i)).concat(entry(1));
const setMeshSelection = vi.fn();
const viewer = { meshSelection: null, setMeshSelection };
const manager = { listObjects: () => Promise.resolve(objects) };

vi.mock("../../platform/stores/sceneStore", () => ({
  useSceneStore: (pick: (s: unknown) => unknown) => pick({ transformContext: {}, patchSceneLayer: vi.fn() }),
}));
vi.mock("../../platform/stores/viewerStore", () => ({
  useViewerStore: (pick: (s: unknown) => unknown) => pick(viewer),
}));
vi.mock("../../platform/stores/modeStore", () => ({
  useModeStore: (pick: (s: unknown) => unknown) => pick({ displayMode: "2D", setInteractionMode: vi.fn() }),
}));
vi.mock("./store/meshSlice", () => ({
  useMeshStore: (pick: (s: unknown) => unknown) => pick({ meshSystems: { layer: manager } }),
}));
vi.mock("../meshDesign/store/meshDesignStore", () => ({ useMeshDesignStoreApi: () => ({}) }));
vi.mock("../meshDesign/commit/loadCollection", () => ({ loadObjectsFromCollection: vi.fn() }));
vi.mock("../../platform/model/collectionPlacement", () => ({ resolveCollectionMatrix: () => new THREE.Matrix4() }));
vi.mock("./useNavigateToMeshObject", () => ({ meshObjectBox: vi.fn(), useNavigateToMeshBox: () => vi.fn() }));
vi.mock("./MeshObjectSummary", () => ({ MeshObjectActions: () => null, meshObjectSize: () => null }));

import { MeshLayerSection } from "./MeshesPanel";

const layer = { id: "layer", visible: true } as never;
const collection = { id: "7" } as never;

describe("MeshLayerSection", () => {
  beforeEach(() => setMeshSelection.mockClear());
  afterEach(cleanup);

  it("names the collection on its own, not inside the card that names it already", async () => {
    const { rerender } = render(<MeshLayerSection layer={layer} collection={collection} />);
    await screen.findByText("#1000");
    expect(screen.queryByText("Mesh 7")).toBeTruthy();
    rerender(<MeshLayerSection layer={layer} collection={collection} inCard />);
    expect(screen.queryByText("Mesh 7")).toBeNull();
  });

  it("puts the exact id first, past the row cap, and selects it", async () => {
    render(<MeshLayerSection layer={layer} collection={collection} inCard />);
    await screen.findByText("#1000");
    expect(screen.queryByText("#1")).toBeNull();
    fireEvent.change(screen.getByPlaceholderText("Filter by object id"), { target: { value: "1" } });
    fireEvent.click(screen.getByText("#1"));
    expect(setMeshSelection).toHaveBeenCalledWith(expect.objectContaining({ layerId: "layer", objectId: 1 }));
  });
});
