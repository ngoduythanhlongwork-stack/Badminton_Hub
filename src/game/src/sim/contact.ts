import { COURT, type End, type ServiceCourt } from "./court";
import { BOUNDS, type Action, type Family, type Grade, type Hand } from "./player";
import { gauss, type Rng } from "./rng";
import { SHOTS, type ShotType } from "./shots";
import { DT } from "./shuttle";
import { clamp, dist, type Vec3 } from "./vec";

/** Where each kind of stroke wants to meet the shuttle, relative to the feet. */
const SWEET: Record<Family, { right: number; forward: number; height: number }> = {
  overhead: { right: 0.25, forward: 0.2, height: 2.45 },
  side: { right: 0.75, forward: 0.35, height: 1.3 },
  under: { right: 0.45, forward: 0.75, height: 0.55 },
};

/** How far from that point the racket can still get to the shuttle. */
export const REACH: Record<Family, number> = { overhead: 0.9, side: 1.0, under: 1.15 };
/** Without a jump nobody reaches higher than this. */
export const MAX_CONTACT_HEIGHT = 3.05;
/** Timing windows in seconds, and how close the shuttle must pass at its nearest. */
export const GRADE_WINDOW = { perfect: 0.05, good: 0.12 } as const;
export const GRADE_DISTANCE = { perfect: 0.35, good: 0.7 } as const;
/** Standard deviation of the landing point in metres, before the shot's own factor. */
export const SPREAD: Record<Grade, number> = { perfect: 0.08, good: 0.22, early: 0.7, late: 0.7, miss: 0 };
/**
 * Good and perfect shots are aimed at least this far inside the lines, and never closer than about two standard
 * deviations of their own spread: a shot the game called "Tốt" should land out only once in a long while.
 */
const LINE_MARGIN = 0.4;
const MARGIN_IN_SIGMAS = 2.2;

export const familyFor = (height: number): Family => (height >= 1.85 ? "overhead" : height >= 0.95 ? "side" : "under");

/** Forehand when the shuttle is on the racket side (everyone is right-handed), backhand otherwise. */
export const handFor = (pos: Vec3, end: End, shuttle: Vec3): Hand => ((shuttle.x - pos.x) * end >= -0.15 ? "fore" : "back");

export function idealPoint(pos: Vec3, end: End, family: Family, hand: Hand): Vec3 {
  const o = SWEET[family];
  const right = hand === "fore" ? o.right : -o.right * 0.8;
  return { x: pos.x + right * end, y: o.height, z: pos.z - o.forward * end };
}

/**
 * A low shuttle that is out of reach can still be saved by throwing the body at it. `far` is the most the feet
 * travel. The racket then meets the shuttle `meetAt` from the stroke's best point: near enough for "Tốt", too far for
 * "Chuẩn", which stays the reward for getting there on one's feet. `lock` is how long the player is down afterwards
 * before the feet can move, and `slide` the speed the body is still carrying as it lands.
 */
export const DIVE = { far: 1.5, meetAt: 0.6, lock: 0.6, slide: 2.2 } as const;

/**
 * Where the feet must get to for a dive from `pos` to reach the shuttle at `meet`, and how far that is. Null when
 * there is no dive to make: the shuttle is not a low one, an ordinary stroke reaches it, or it is too far even so.
 */
export function diveTo(pos: Vec3, end: End, meet: Vec3): { x: number; z: number; far: number } | null {
  if (familyFor(meet.y) !== "under" || meet.y < 0.05) return null;
  const hand = handFor(pos, end, meet);
  const ideal = idealPoint(pos, end, "under", hand);
  if (dist(meet, ideal) <= REACH.under) return null;
  const dx = meet.x - ideal.x;
  const dz = meet.z - ideal.z;
  // Out of reach, and never more than half a metre above or below the best point: the gap is mostly along the floor.
  const flat = Math.hypot(dx, dz);
  const dy = meet.y - ideal.y;
  const far = flat - Math.sqrt(Math.max(0, DIVE.meetAt * DIVE.meetAt - dy * dy));
  if (far > DIVE.far) return null;
  // Nobody dives under the net or into the next court.
  const x = clamp(pos.x + (dx / flat) * far, -BOUNDS.maxAcross, BOUNDS.maxAcross);
  const z = clamp((pos.z + (dz / flat) * far) * end, BOUNDS.minDepth, BOUNDS.maxDepth) * end;
  if (dist(meet, idealPoint({ x, y: 0, z }, end, "under", hand)) > REACH.under) return null;
  return { x, z, far: Math.hypot(x - pos.x, z - pos.z) };
}

export interface Judgement {
  grade: Grade;
  /** Seconds; negative when the racket came through before the shuttle's best moment. */
  timingError: number;
  closest: number;
}

/**
 * The racket meets the shuttle wherever it is when the racket comes through, if that is within reach.
 * The grade says how far that moment was from the shuttle's best one: its closest pass to the ideal point.
 */
export function judgeContact(ideal: Vec3, reach: number, shuttleNow: Vec3, hitAt: number, pathAt: (t: number) => Vec3): Judgement {
  if (dist(shuttleNow, ideal) > reach || shuttleNow.y > MAX_CONTACT_HEIGHT || shuttleNow.y < 0.05) {
    return { grade: "miss", timingError: 0, closest: dist(shuttleNow, ideal) };
  }
  let best = hitAt;
  let closest = Infinity;
  for (let t = hitAt - 0.25; t <= hitAt + 0.25; t += DT) {
    const d = dist(pathAt(t), ideal);
    if (d < closest) {
      closest = d;
      best = t;
    }
  }
  const timingError = hitAt - best;
  const off = Math.abs(timingError);
  let grade: Grade;
  if (off <= GRADE_WINDOW.perfect + 1e-6 && closest <= GRADE_DISTANCE.perfect) grade = "perfect";
  else if (off <= GRADE_WINDOW.good + 1e-6 && closest <= GRADE_DISTANCE.good) grade = "good";
  else grade = timingError < 0 ? "early" : "late";
  return { grade, timingError, closest };
}

/** The same button gives a different shot depending on how high, and how near the net, the shuttle is met. */
export function resolveShot(action: Action, contactHeight: number, distToNet: number): ShotType {
  switch (action) {
    case "clear":
      return contactHeight >= 1.7 ? "clear" : "lift";
    case "drop":
      return contactHeight < 1.7 && distToNet <= 2.2 ? "net" : "drop";
    case "smash":
      return contactHeight >= 2.0 ? "smash" : contactHeight >= 1.2 ? "drive" : "lift";
    case "drive":
      return contactHeight >= 0.9 ? "drive" : "lift";
  }
}

/** Where the shot is meant to land: the shot's own depth, moved by the held direction, blurred by the grade. */
export function shotTarget(
  shot: ShotType,
  hitterEnd: End,
  contact: Vec3,
  aim: { right: number; forward: number },
  grade: Grade,
  rng: Rng,
  serveTo?: ServiceCourt,
): Vec3 {
  const p = SHOTS[shot];
  const clean = grade === "perfect" || grade === "good";
  const sigma = SPREAD[grade] * p.spread;
  const margin = clean ? Math.max(LINE_MARGIN, MARGIN_IN_SIGMAS * sigma) : LINE_MARGIN;
  const maxX = COURT.singlesHalfWidth - margin;
  let depth = p.depth + clamp(aim.forward, -1, 1) * p.depthAim;
  let x: number;
  if (serveTo) {
    // The receiver's court, seen from above: their right is on the +x side when they stand on z > 0.
    const sign = -hitterEnd * (serveTo === "right" ? 1 : -1);
    const across = clamp(1.3 + clamp(aim.right, -1, 1) * hitterEnd * sign * 0.75, 0.45, maxX);
    x = sign * across;
    // A serve has a front line as well as a back one.
    depth = Math.max(depth, COURT.shortService + Math.max(0.25, MARGIN_IN_SIGMAS * sigma));
  } else if (Math.abs(aim.right) > 0.3) {
    x = clamp(aim.right, -1, 1) * hitterEnd * maxX;
  } else {
    x = clamp(contact.x * 0.6, -maxX, maxX);
  }
  if (clean) depth = Math.min(depth, COURT.halfLength - margin);
  else depth *= 0.8;
  x += gauss(rng) * sigma;
  depth += gauss(rng) * sigma;
  if (clean) depth = Math.max(0.3, depth);
  return { x, y: 0, z: -hitterEnd * depth };
}
