import { describe, expect, it } from "vitest";

import { meshCollectionStructure } from "./sceneContextTarget";

const layers = [
  { id: "layer:mesh", __typename: "MeshLayer", collection: { id: "42" } },
  { id: "layer:empty-mesh", __typename: "MeshLayer", collection: null },
  { id: "layer:network", __typename: "NetworkLayer", collection: { id: "7" } },
  { id: "layer:annotations", __typename: "AnnotationLayer" },
];

describe("meshCollectionStructure", () => {
  it("a picked mesh layer names its collection", () => {
    expect(meshCollectionStructure("layer:mesh", layers)).toEqual({
      identifier: "@mikro/meshcollection",
      id: "42",
    });
  });

  it("names nothing for a mesh layer without a collection, another kind of layer, or a gone one", () => {
    expect(meshCollectionStructure("layer:empty-mesh", layers)).toBeNull();
    expect(meshCollectionStructure("layer:network", layers)).toBeNull();
    expect(meshCollectionStructure("layer:annotations", layers)).toBeNull();
    expect(meshCollectionStructure("layer:gone", layers)).toBeNull();
  });
});
