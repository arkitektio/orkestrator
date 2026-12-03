import * as THREE from "three";
import * as TSLTyped from "three/tsl";
import type { BrickAtlas } from "./brickAtlas";

/* eslint-disable @typescript-eslint/no-explicit-any */
const TSL = TSLTyped as any;

/**
 * The atlas as the shaders see it: ONE base texture node and ONE texel-extent
 * uniform per atlas, shared by every material built over its pool.
 *
 * An atlas can grow (`growBrickAtlas`): a bigger texture replaces the old one
 * and every material must follow in the same tick. Materials are memoized on
 * the pool (`BrickVolumeLayer`'s bundle), so nothing would rebuild them, and
 * each used to hold the raw texture and its own `uAtlasTexels`. Now every tap
 * is `nodes.texture.sample(uv)` / `.load(uv)`: TSL clones a sample with
 * `referenceNode` = this base, a clone's `value` reads through it, and the
 * texture binding rebinds when that value changes (`NodeSampledTexture`). So
 * `syncAtlasNodes` swaps the texture for every material at once, and the
 * extent uniform moves with it: a frame never divides by the old size.
 *
 * Never sample the base itself: `texture3D(base, uv)` would wrap the NODE as
 * if it were a texture. Go through `.sample` / `.load`.
 */
export type AtlasNodes = {
  texture: any;
  texels: { value: THREE.Vector3 };
};

const nodesByAtlas = new WeakMap<BrickAtlas, AtlasNodes>();

export function atlasNodesFor(atlas: BrickAtlas): AtlasNodes {
  let nodes = nodesByAtlas.get(atlas);
  if (!nodes) {
    nodes = {
      texture: TSL.texture3D(atlas.texture),
      texels: TSL.uniform(new THREE.Vector3(atlas.size[0], atlas.size[1], atlas.size[2]), "vec3"),
    };
    nodesByAtlas.set(atlas, nodes);
  }
  return nodes;
}

/** Point the shared nodes at the atlas's CURRENT texture and extents. */
export function syncAtlasNodes(atlas: BrickAtlas): void {
  const nodes = nodesByAtlas.get(atlas);
  if (!nodes) return;
  nodes.texture.value = atlas.texture;
  nodes.texels.value.set(atlas.size[0], atlas.size[1], atlas.size[2]);
}
