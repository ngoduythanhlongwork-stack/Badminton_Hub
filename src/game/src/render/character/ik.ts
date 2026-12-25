import { add, len, scale, sub, type Vec3 } from "../../sim/vec";

const dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: Vec3, b: Vec3): Vec3 => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });

/**
 * A two-bone limb (shoulder–elbow–hand, hip–knee–foot): where the middle joint goes so that the end reaches `target`.
 * `bend` says which way the joint should point (a knee forwards, an elbow out and back); only its part square to
 * the limb's line is used. A target out of reach gives a straight limb pointing at it, and `end` says where it stops.
 */
export function solveLimb(root: Vec3, target: Vec3, upper: number, lower: number, bend: Vec3): { mid: Vec3; end: Vec3 } {
  const to = sub(target, root);
  const d = len(to);
  // With the target on the root there is no line to work from; hang the limb straight down.
  const dir = d > 1e-6 ? scale(to, 1 / d) : { x: 0, y: -1, z: 0 };
  const c = Math.min(upper + lower, Math.max(Math.abs(upper - lower) + 1e-4, d));
  const along = (upper * upper - lower * lower + c * c) / (2 * c);
  const out = Math.sqrt(Math.max(0, upper * upper - along * along));

  let side = sub(bend, scale(dir, dot(bend, dir)));
  if (len(side) < 1e-6) {
    // The hint lies along the limb: any square direction will do, as long as it is the same one every frame.
    side = cross(dir, Math.abs(dir.y) < 0.9 ? { x: 0, y: 1, z: 0 } : { x: 1, y: 0, z: 0 });
  }
  side = scale(side, 1 / len(side));

  return { mid: add(add(root, scale(dir, along)), scale(side, out)), end: add(root, scale(dir, c)) };
}
