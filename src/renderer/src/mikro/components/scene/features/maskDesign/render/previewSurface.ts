import * as THREE from "three";

import type { WorldRect } from "../session/cut";
import type { MaskPlane } from "../session/maskEditor";
import { latticeZOf, type PlaneFrame } from "../session/planeMapping";
import type { PreviewImage } from "../tools/preview";
import { PREVIEW_RENDER_ORDER } from "./renderOrder";


/**
 * One quad that shows a `PreviewImage` on the plane: the texture is reused
 * while its size allows (a brush footprint keeps its size from move to move),
 * placed through the layer's affine like the draft tiles.
 */
export class PreviewSurface {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private texture: THREE.DataTexture | null = null;
  private readonly scratch = new THREE.Matrix4();

  constructor() {
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    );
    this.mesh.matrixAutoUpdate = false;
    this.mesh.renderOrder = PREVIEW_RENDER_ORDER;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  show(frame: PlaneFrame, plane: MaskPlane, image: PreviewImage): void {
    this.upload(image);
    const width = image.width * image.stepX;
    const height = image.height * image.stepY;
    const z = latticeZOf(frame, plane);
    this.mesh.matrix
      .copy(frame.latticeToWorld)
      .multiply(this.scratch.makeTranslation(image.originX + width / 2, image.originY + height / 2, z))
      .multiply(this.scratch.makeScale(width, height, 1));
    this.mesh.matrixWorldNeedsUpdate = true;
    this.mesh.visible = true;
  }

  /** An image laid straight on the view's plane at world z `z`: an oblique stack's preview, sampled as its cut is. */
  showWorld(rect: WorldRect, z: number, image: { width: number; height: number; rgba: Uint8Array }): void {
    this.upload(image);
    this.mesh.matrix
      .makeTranslation(rect.x + rect.width / 2, rect.y + rect.height / 2, z)
      .multiply(this.scratch.makeScale(rect.width, rect.height, 1));
    this.mesh.matrixWorldNeedsUpdate = true;
    this.mesh.visible = true;
  }

  private upload(image: { width: number; height: number; rgba: Uint8Array }): void {
    let texture = this.texture;
    if (!texture || texture.image.width !== image.width || texture.image.height !== image.height) {
      texture?.dispose();
      texture = new THREE.DataTexture(image.rgba, image.width, image.height, THREE.RGBAFormat);
      texture.magFilter = THREE.NearestFilter;
      texture.minFilter = THREE.NearestFilter;
      texture.generateMipmaps = false;
      this.texture = texture;
      this.mesh.material.map = texture;
      this.mesh.material.needsUpdate = true;
    } else {
      (texture.image.data as Uint8Array).set(image.rgba);
    }
    texture.needsUpdate = true;
  }

  hide(): boolean {
    const was = this.mesh.visible;
    this.mesh.visible = false;
    return was;
  }

  dispose(): void {
    this.texture?.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
