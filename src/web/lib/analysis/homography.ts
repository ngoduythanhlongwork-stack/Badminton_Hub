import type { Point, Quad } from "./court";

/*
 * The plane-to-plane map between the video frame and the court floor. Four marked corners fix it;
 * after that every pixel on the floor (a player's feet) has a position in metres. It holds only for
 * points on the floor: a shuttle in the air has no such position from one camera.
 */

/** Row-major 3 × 3. */
export type Homography = [number, number, number, number, number, number, number, number, number];

/** Solves a·x = b in place by Gaussian elimination with partial pivoting; null when a is singular. */
function solve(a: number[][], b: number[]): number[] | null {
  const n = b.length;
  for (let column = 0; column < n; column += 1) {
    let pivot = column;
    for (let row = column + 1; row < n; row += 1) {
      if (Math.abs(a[row][column]) > Math.abs(a[pivot][column])) pivot = row;
    }
    if (Math.abs(a[pivot][column]) < 1e-10) return null;
    [a[column], a[pivot]] = [a[pivot], a[column]];
    [b[column], b[pivot]] = [b[pivot], b[column]];
    for (let row = column + 1; row < n; row += 1) {
      const factor = a[row][column] / a[column][column];
      for (let k = column; k < n; k += 1) a[row][k] -= factor * a[column][k];
      b[row] -= factor * b[column];
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let row = n - 1; row >= 0; row -= 1) {
    let sum = b[row];
    for (let k = row + 1; k < n; k += 1) sum -= a[row][k] * x[k];
    x[row] = sum / a[row][row];
  }
  return x;
}

/** The map that takes each corner of `from` to the same corner of `to`; null when the corners do not span a plane. */
export function homography(from: Quad, to: Quad): Homography | null {
  const a: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i += 1) {
    const { x, y } = from[i];
    const { x: u, y: v } = to[i];
    a.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    a.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }
  const h = solve(a, b);
  if (!h || h.some((value) => !Number.isFinite(value))) return null;
  return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
}

export function project(h: Homography, point: Point): Point {
  const w = h[6] * point.x + h[7] * point.y + h[8];
  return { x: (h[0] * point.x + h[1] * point.y + h[2]) / w, y: (h[3] * point.x + h[4] * point.y + h[5]) / w };
}

/**
 * Whether four corners marked on a picture (near left, near right, far right, far left; y grows
 * downwards) can be a court seen from behind its near baseline: in that order around a convex
 * shape, near corners below far ones, and not collapsed. Corners dragged across each other give a
 * map that folds the floor over; corners swapped left for right or near for far give a map that
 * silently mirrors every player.
 */
export function isUsableQuad(quad: Quad): boolean {
  let sign = 0;
  let twiceArea = 0;
  for (let i = 0; i < 4; i += 1) {
    const a = quad[i];
    const b = quad[(i + 1) % 4];
    const c = quad[(i + 2) % 4];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (cross === 0) return false;
    if (sign === 0) sign = Math.sign(cross);
    else if (Math.sign(cross) !== sign) return false;
    twiceArea += a.x * b.y - b.x * a.y;
  }
  // Near left → near right → far right runs anticlockwise on a screen, which is a negative area here.
  if (twiceArea >= 0) return false;
  if (quad[0].y + quad[1].y <= quad[2].y + quad[3].y) return false;
  const width = Math.max(...quad.map((p) => p.x)) - Math.min(...quad.map((p) => p.x));
  const height = Math.max(...quad.map((p) => p.y)) - Math.min(...quad.map((p) => p.y));
  // Under 1% of the square on its longer side is a sliver: one pixel of error there is metres on the floor.
  return Math.abs(twiceArea) / 2 > 0.01 * Math.max(width, height) ** 2;
}
