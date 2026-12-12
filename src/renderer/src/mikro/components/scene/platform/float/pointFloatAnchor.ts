import type { FloatAnchor, FloatView } from "./SceneFloat";
import { projectToScreen } from "./projectScreenRect";

/**
 * Where a float opened at a click attaches: the world point under it, so the
 * float follows the camera like a shape's card — or, when the click ray met
 * nothing to put one on, the click's canvas pixel.
 */
export type ClickAnchor =
  | { kind: "world"; point: [number, number, number] }
  | { kind: "screen"; point: { x: number; y: number } };

/** Up-right of the click, clear of the cursor: as a shape's card sits. */
export const CLICK_POINTER_OFFSET_PX = 12;

/** The `SceneFloat` anchor of a click anchor. Memoise the result per anchor. */
export const clickFloatAnchor =
  (at: ClickAnchor) =>
  ({ viewProjection, viewport }: FloatView): FloatAnchor | null => {
    const point =
      at.kind === "world"
        ? projectToScreen(at.point[0], at.point[1], at.point[2], viewProjection, viewport)
        : at.point;
    return point
      ? {
          kind: "point",
          point: { x: point.x + CLICK_POINTER_OFFSET_PX, y: point.y - CLICK_POINTER_OFFSET_PX },
        }
      : null;
  };
