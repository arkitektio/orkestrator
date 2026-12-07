/**
 * The 2D tools' geometry, on one plane of the mask: which voxels a brush dab,
 * a lasso or a fill covers. Pure — positions in, `(x, y)` voxel visits out —
 * so it is testable without a scene, a store or a GPU.
 *
 * Coordinates are the LATTICE of the plane: voxel `(i, j)` is the cell
 * `[i, i + 1) × [j, j + 1)`, its centre at `(i + 0.5, j + 0.5)`. A pointer
 * lands as a lattice point (`session/planeMapping.ts`), and a voxel is
 * covered when its CENTRE is — the same rule a rasterizer uses, so a lasso
 * and the brush agree on its edge.
 */

export type Point2 = readonly [number, number];
export type Visit = (x: number, y: number) => void;
/** The plane's extent in voxels. */
export type PlaneSize = { width: number; height: number };

const clampInt = (value: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, value));

/**
 * Every voxel whose centre lies within `radius` of the segment `a`–`b`: one
 * brush dab when `a === b`, the swept capsule between two pointer samples
 * otherwise, so a fast stroke leaves no gaps. The voxel under `b` is always
 * included, so the smallest brush still paints one voxel.
 */
export const capsuleVoxels = (a: Point2, b: Point2, radius: number, size: PlaneSize, visit: Visit): void => {
  const r = Math.max(0, radius);
  const minX = clampInt(Math.floor(Math.min(a[0], b[0]) - r), 0, size.width - 1);
  const maxX = clampInt(Math.ceil(Math.max(a[0], b[0]) + r), 0, size.width - 1);
  const minY = clampInt(Math.floor(Math.min(a[1], b[1]) - r), 0, size.height - 1);
  const maxY = clampInt(Math.ceil(Math.max(a[1], b[1]) + r), 0, size.height - 1);
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lengthSq = dx * dx + dy * dy;
  const r2 = r * r;
  const hitX = Math.floor(b[0]);
  const hitY = Math.floor(b[1]);
  let hitVisited = false;
  for (let y = minY; y <= maxY; y++) {
    const cy = y + 0.5;
    for (let x = minX; x <= maxX; x++) {
      const cx = x + 0.5;
      let t = lengthSq > 0 ? ((cx - a[0]) * dx + (cy - a[1]) * dy) / lengthSq : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = cx - (a[0] + t * dx);
      const ey = cy - (a[1] + t * dy);
      if (ex * ex + ey * ey <= r2) {
        if (x === hitX && y === hitY) hitVisited = true;
        visit(x, y);
      }
    }
  }
  if (!hitVisited && hitX >= 0 && hitX < size.width && hitY >= 0 && hitY < size.height) visit(hitX, hitY);
};

/**
 * Every voxel whose centre is inside the closed polygon (even-odd), by
 * scanline: one row at a time, the crossings sorted, the spans between
 * pairs filled.
 */
export const polygonVoxels = (points: readonly Point2[], size: PlaneSize, visit: Visit): void => {
  if (points.length < 3) return;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [, y] of points) {
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  const fromRow = clampInt(Math.floor(minY), 0, size.height - 1);
  const toRow = clampInt(Math.ceil(maxY), 0, size.height - 1);
  const crossings: number[] = [];
  for (let row = fromRow; row <= toRow; row++) {
    const cy = row + 0.5;
    crossings.length = 0;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [xi, yi] = points[i];
      const [xj, yj] = points[j];
      // Half-open in y, so a vertex on the scanline counts once.
      if (yi > cy !== yj > cy) crossings.push(xi + ((cy - yi) / (yj - yi)) * (xj - xi));
    }
    crossings.sort((p, q) => p - q);
    for (let k = 0; k + 1 < crossings.length; k += 2) {
      // Centres in [left, right): x + 0.5 >= left  ⇔  x >= ceil(left - 0.5).
      const from = clampInt(Math.ceil(crossings[k] - 0.5), 0, size.width);
      const to = clampInt(Math.ceil(crossings[k + 1] - 0.5), 0, size.width);
      for (let x = from; x < to; x++) visit(x, row);
    }
  }
};

export type FloodResult = { filled: number; truncated: boolean };

/**
 * The 4-connected region of `seed`'s value, within `bounds` (inclusive voxel
 * box), visited span by span. Stops after `limit` voxels and says so: a fill
 * on the background of a fresh mask is the whole plane, and the caller decides
 * whether that is what was meant.
 *
 * A voxel is visited once (a mark of its own), so `visit` may write as it
 * goes. A truncated fill has already visited voxels: the caller throws that
 * edit away. `openEdges` marks sides of `bounds` that are a window's, not the
 * plane's: a region that reaches one goes on past it, so the fill is
 * truncated rather than cut off there.
 */
export const floodVoxels = (
  seed: Point2,
  read: (x: number, y: number) => number,
  bounds: { minX: number; minY: number; maxX: number; maxY: number },
  limit: number,
  visit: Visit,
  openEdges: { minX?: boolean; minY?: boolean; maxX?: boolean; maxY?: boolean } = {},
): FloodResult => {
  const sx = Math.floor(seed[0]);
  const sy = Math.floor(seed[1]);
  if (sx < bounds.minX || sx > bounds.maxX || sy < bounds.minY || sy > bounds.maxY) {
    return { filled: 0, truncated: false };
  }
  const target = read(sx, sy);
  const width = bounds.maxX - bounds.minX + 1;
  const height = bounds.maxY - bounds.minY + 1;
  const seen = new Uint8Array(width * height);
  const mark = (x: number, y: number) => (seen[(y - bounds.minY) * width + (x - bounds.minX)] = 1);
  const marked = (x: number, y: number) => seen[(y - bounds.minY) * width + (x - bounds.minX)] === 1;
  const open = (x: number, y: number) => !marked(x, y) && read(x, y) === target;

  const stack: number[] = [sx, sy];
  let filled = 0;
  while (stack.length > 0) {
    const y = stack.pop()!;
    let x = stack.pop()!;
    if (!open(x, y)) continue;
    while (x > bounds.minX && open(x - 1, y)) x--;
    let upOpen = false;
    let downOpen = false;
    for (; x <= bounds.maxX && open(x, y); x++) {
      if (filled >= limit) return { filled, truncated: true };
      if (
        (openEdges.minX && x === bounds.minX) ||
        (openEdges.maxX && x === bounds.maxX) ||
        (openEdges.minY && y === bounds.minY) ||
        (openEdges.maxY && y === bounds.maxY)
      ) {
        return { filled, truncated: true };
      }
      mark(x, y);
      visit(x, y);
      filled++;
      if (y > bounds.minY) {
        const up = open(x, y - 1);
        if (up && !upOpen) stack.push(x, y - 1);
        upOpen = up;
      }
      if (y < bounds.maxY) {
        const down = open(x, y + 1);
        if (down && !downOpen) stack.push(x, y + 1);
        downOpen = down;
      }
    }
  }
  return { filled, truncated: false };
};

export type Box3 = { minX: number; minY: number; minZ: number; maxX: number; maxY: number; maxZ: number };

/**
 * `floodVoxels` through the slices: the 6-connected region of the seed's
 * value within `bounds` (inclusive; z counts slices of the stack). The same
 * contract — one visit per voxel, `limit`, and `openEdges` for the sides of
 * `bounds` that are a window's and not the grid's, where reaching one means
 * the region goes on and the fill is truncated.
 */
export const floodVolume = (
  seed: readonly [number, number, number],
  read: (x: number, y: number, z: number) => number,
  bounds: Box3,
  limit: number,
  visit: (x: number, y: number, z: number) => void,
  openEdges: Partial<Record<keyof Box3, boolean>> = {},
): FloodResult => {
  const [sx, sy, sz] = seed;
  if (sx < bounds.minX || sx > bounds.maxX || sy < bounds.minY || sy > bounds.maxY || sz < bounds.minZ || sz > bounds.maxZ) {
    return { filled: 0, truncated: false };
  }
  const target = read(sx, sy, sz);
  const width = bounds.maxX - bounds.minX + 1;
  const height = bounds.maxY - bounds.minY + 1;
  const depth = bounds.maxZ - bounds.minZ + 1;
  const seen = new Uint8Array(width * height * depth);
  const at = (x: number, y: number, z: number) =>
    ((z - bounds.minZ) * height + (y - bounds.minY)) * width + (x - bounds.minX);
  const stack: number[] = [sx, sy, sz];
  seen[at(sx, sy, sz)] = 1;
  let filled = 0;
  const offer = (x: number, y: number, z: number) => {
    if (x < bounds.minX || x > bounds.maxX || y < bounds.minY || y > bounds.maxY || z < bounds.minZ || z > bounds.maxZ) return;
    const cell = at(x, y, z);
    if (seen[cell]) return;
    seen[cell] = 1;
    if (read(x, y, z) === target) stack.push(x, y, z);
  };
  while (stack.length > 0) {
    const z = stack.pop()!;
    const y = stack.pop()!;
    const x = stack.pop()!;
    if (filled >= limit) return { filled, truncated: true };
    if (
      (openEdges.minX && x === bounds.minX) ||
      (openEdges.maxX && x === bounds.maxX) ||
      (openEdges.minY && y === bounds.minY) ||
      (openEdges.maxY && y === bounds.maxY) ||
      (openEdges.minZ && z === bounds.minZ) ||
      (openEdges.maxZ && z === bounds.maxZ)
    ) {
      return { filled, truncated: true };
    }
    visit(x, y, z);
    filled++;
    offer(x - 1, y, z);
    offer(x + 1, y, z);
    offer(x, y - 1, z);
    offer(x, y + 1, z);
    offer(x, y, z - 1);
    offer(x, y, z + 1);
  }
  return { filled, truncated: false };
};
