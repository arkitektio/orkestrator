import { describe, expect, it } from "vitest";
import { judgedSources, type SeenLayer } from "./judgedSources";

const image = (id: string, lens = `lens-${id}`): SeenLayer => ({
  __typename: "IntensityLayer",
  id,
  lens: { id: lens },
});

const judged = (
  over: Partial<Parameters<typeof judgedSources>[0]> & { sceneLayers: SeenLayer[]; hidden?: string[] },
) => {
  const { hidden = [], ...rest } = over;
  const entries = judgedSources({
    sceneId: "scene",
    layers: rest.sceneLayers
      .filter((layer) => layer.__typename === "IntensityLayer")
      .map((layer) => ({ id: layer.id, visible: !hidden.includes(layer.id) })),
    followed: [],
    dataLayerId: null,
    ...rest,
  });
  return Object.fromEntries(entries.map((entry) => [entry.lens, entry.role]));
};

describe("judgedSources", () => {
  const two = [image("map2"), image("dapi")];

  it("says the layer the gesture followed over the one picked", () => {
    expect(judged({ sceneLayers: two, followed: ["map2"], dataLayerId: "dapi" })).toEqual({
      "lens-map2": "traced_on",
      "lens-dapi": "visible",
    });
  });

  it("takes the picked data layer, or the only one shown, but never a default", () => {
    expect(judged({ sceneLayers: two, dataLayerId: "dapi" })).toEqual({
      "lens-map2": "visible",
      "lens-dapi": "traced_on",
    });
    expect(judged({ sceneLayers: two })).toEqual({ "lens-map2": "visible", "lens-dapi": "visible" });
    // Picked but hidden: it was not looked at.
    expect(judged({ sceneLayers: two, dataLayerId: "dapi", hidden: ["dapi"] })).toEqual({
      "lens-map2": "traced_on",
    });
  });

  it("names a lens two layers draw once, with the stronger role", () => {
    expect(
      judged({ sceneLayers: [image("a", "one"), image("b", "one"), image("c")], followed: ["b"] }),
    ).toEqual({ one: "traced_on", "lens-c": "visible" });
  });

  it("counts a visible mask or someone else's drawings, not the scene's own or a fixture", () => {
    const drawings = (id: string, scene: string): SeenLayer => ({
      __typename: "AnnotationLayer",
      id,
      lens: { id: `lens-${id}` },
      annotationCollection: { scene: { id: scene } },
    });
    expect(
      judged({
        sceneLayers: [
          image("map2"),
          drawings("own", "scene"),
          drawings("rater", "elsewhere"),
          { __typename: "MeshLayer", id: "mesh", lens: { id: "lens-mesh" }, visible: false },
          { __typename: "FixtureLayer", id: "dish", lens: { id: "lens-dish" } },
        ],
      }),
    ).toEqual({ "lens-map2": "traced_on", "lens-rater": "visible" });
  });
});
