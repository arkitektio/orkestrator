/** Screen pixels between press and release: further than this is a drag, not a click. */
export const CLICK_SLOP_PX = 4;

/** Strictly greater: exactly at the threshold is still a click. */
export function exceedsDragThreshold(
  a: { x: number; y: number },
  b: { x: number; y: number },
  thresholdPx: number = CLICK_SLOP_PX,
): boolean {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy > thresholdPx * thresholdPx;
}
