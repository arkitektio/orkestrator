import {
  DEFAULT_INSTANCE_COLORMAP,
  GOLDEN_RATIO_CONJUGATE,
  INSTANCE_COLORMAP_SPECS,
} from "../../../platform/gpu/instanceColormaps";

/**
 * An id's colour in the draft, computed as the label material colours it
 * (`features/labels/labelNodeMaterials.ts`: hue `fract((id + seed)·φ⁻¹)`,
 * HSV at the default instance palette's saturation and value), so the mask
 * on screen while drawing is the mask the committed LabelLayer shows. A new
 * label layer has seed 0 (`labelUniforms.ts`).
 */

const SPEC = INSTANCE_COLORMAP_SPECS[DEFAULT_INSTANCE_COLORMAP];

const fract = (value: number) => value - Math.floor(value);

/** HSV → RGB in [0, 1], the shader's sector form. */
const hsvToRgb = (hue: number, saturation: number, value: number): [number, number, number] => {
  const h = fract(hue) * 6;
  const c = value * saturation;
  const x = c * (1 - Math.abs((h % 2) - 1));
  const m = value - c;
  const sector = Math.floor(h);
  const [r, g, b] =
    sector < 1 ? [c, x, 0] : sector < 2 ? [x, c, 0] : sector < 3 ? [0, c, x] : sector < 4 ? [0, x, c] : sector < 5 ? [x, 0, c] : [c, 0, x];
  return [r + m, g + m, b + m];
};

export const labelRgb = (id: number, seed = 0): [number, number, number] =>
  hsvToRgb(fract((id + seed) * GOLDEN_RATIO_CONJUGATE), SPEC.saturation, SPEC.value);

/** A CSS colour for an id's swatch. */
export const labelCss = (id: number, seed = 0): string => {
  const [r, g, b] = labelRgb(id, seed);
  return `rgb(${Math.round(r * 255)} ${Math.round(g * 255)} ${Math.round(b * 255)})`;
};

/**
 * One plane of a chunk, as RGBA8 texels: `width × height`, row `j` is voxel
 * row `y = j`. Background is transparent. Colours are memoised per id: a
 * chunk holds few distinct ids.
 */
export const colorizePlane = (
  read: (i: number, j: number) => number,
  width: number,
  height: number,
  opacity: number,
  out: Uint8Array = new Uint8Array(width * height * 4),
): Uint8Array => {
  const cache = new Map<number, number>();
  const alpha = Math.round(Math.max(0, Math.min(1, opacity)) * 255);
  const view = new DataView(out.buffer, out.byteOffset, out.byteLength);
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      const id = read(i, j);
      const at = (j * width + i) * 4;
      if (id === 0) {
        view.setUint32(at, 0);
        continue;
      }
      let packed = cache.get(id);
      if (packed === undefined) {
        const [r, g, b] = labelRgb(id);
        packed = ((Math.round(r * 255) << 24) | (Math.round(g * 255) << 16) | (Math.round(b * 255) << 8) | alpha) >>> 0;
        cache.set(id, packed);
      }
      view.setUint32(at, packed);
    }
  }
  return out;
};
