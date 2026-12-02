export type XY = { x: number; y: number };

export const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

export const mean = (points: XY[]): XY =>
  points.length === 0
    ? { x: 0, y: 0 }
    : {
        x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
        y: points.reduce((sum, point) => sum + point.y, 0) / points.length,
      };

/**
 * d3-force's own LCG, seeded: the random source every layout here hands its
 * simulation (d3 only uses it to part points that coincide), so the same graph
 * from the same positions settles the same way every time.
 */
export const seeded = () => {
  let state = 1;
  return () => (state = (1664525 * state + 1013904223) % 4294967296) / 4294967296;
};

/**
 * Every pair of points closer than `range`, through a uniform grid: only the
 * nine cells around a point can hold one that close. Cells are keyed by a
 * number, not a string; this runs every tick.
 */
export const nearPairs = (positions: XY[], range: number, visit: (i: number, j: number) => void) => {
  const cells = new Map<number, number[]>();
  const key = (cx: number, cy: number) => cx * 65_536 + cy;
  const cx = new Int32Array(positions.length);
  const cy = new Int32Array(positions.length);
  positions.forEach((p, i) => {
    cx[i] = Math.floor(p.x / range);
    cy[i] = Math.floor(p.y / range);
    const k = key(cx[i], cy[i]);
    const list = cells.get(k);
    if (list) list.push(i);
    else cells.set(k, [i]);
  });
  for (let i = 0; i < positions.length; i++) {
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const list = cells.get(key(cx[i] + dx, cy[i] + dy));
        if (!list) continue;
        for (const j of list) if (j > i) visit(i, j);
      }
    }
  }
};
