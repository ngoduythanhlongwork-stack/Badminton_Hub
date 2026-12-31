import { idealPoint, REACH } from "./contact";
import type { End } from "./court";
import type { Player, Stroke } from "./player";
import { add, clamp, len, lerp3, scale, sub, type Vec3 } from "./vec";

const smooth = (t: number): number => {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
};

/** A point given in the player's own terms: metres to their right, above the floor and towards the net. */
const local = (p: Player, end: End, right: number, height: number, forward: number): Vec3 => ({
  x: p.pos.x + right * end,
  y: height,
  z: p.pos.z - forward * end,
});

/** Where the racket head waits between strokes: in front of the body, a little to the racket side. */
export const restPoint = (p: Player, end: End): Vec3 => local(p, end, 0.38, 1.05, 0.32);

/**
 * Where the racket is swung at. A stroke that will reach the shuttle goes to the shuttle itself; one that will not
 * still swings, through the nearest point the arm can get to, so a miss looks like a miss and not like a stretch.
 */
export function swingTarget(p: Player, end: End, s: Stroke): Vec3 {
  const ideal = idealPoint(p.pos, end, s.family, s.hand, s.family === "overhead" ? s.lift : 0, s.reachFor);
  const off = sub(s.reachFor, ideal);
  const far = len(off);
  return far <= REACH[s.family] ? s.reachFor : add(ideal, scale(off, REACH[s.family] / far));
}

/** How far through its wind-up (0 to 1, button to contact) and its recovery (0 to 1, contact to ready) a stroke is. */
export function strokeProgress(s: Stroke, now: number): { windup: number; recover: number } {
  return {
    windup: clamp((now - s.startedAt) / Math.max(1e-6, s.hitAt - s.startedAt), 0, 1),
    recover: clamp((now - s.hitAt) / Math.max(1e-6, s.endsAt - s.hitAt), 0, 1),
  };
}

/**
 * The racket head's position at any moment. This is the one description of the swing: the contact is judged where
 * this path is at `hitAt`, and the drawn arm follows the same path, so what the player sees is what hit.
 */
export function racketHeadAt(p: Player, end: End, now: number): Vec3 {
  const rest = restPoint(p, end);
  const s = p.stroke;
  if (!s) return rest;
  const side = s.hand === "fore" ? 1 : -1;
  // The top of the backswing for each kind of stroke.
  const back =
    s.family === "overhead"
      ? local(p, end, 0.3 * side, 1.9 + s.lift, -0.45)
      : s.family === "side"
        ? local(p, end, 0.95 * side, 1.35, -0.5)
        : local(p, end, 0.5 * side, 0.9, -0.35);
  const target = swingTarget(p, end, s);
  const { windup, recover } = strokeProgress(s, now);
  if (now < s.hitAt) {
    // Draw back for the first part of the wind-up, then whip through.
    return windup < 0.45 ? lerp3(rest, back, smooth(windup / 0.45)) : lerp3(back, target, smooth((windup - 0.45) / 0.55));
  }
  return lerp3(target, rest, smooth(recover));
}
