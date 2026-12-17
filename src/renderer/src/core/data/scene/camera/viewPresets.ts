/** The views a 3D stage (Y up) offers: scene bloks, a room. */
export type ViewPreset = "iso" | "front" | "side" | "top";

/** The direction each view looks from, toward what it frames. */
export const VIEW_DIRECTIONS: Record<ViewPreset, [number, number, number]> = {
  iso: [1, 0.8, 1],
  front: [0, 0.25, 1],
  side: [1, 0.25, 0],
  top: [0, 1, 0.001],
};

export const VIEW_LABELS: Record<ViewPreset, string> = { iso: "Iso", front: "Front", side: "Side", top: "Top" };
