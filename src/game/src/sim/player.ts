import type { End, Side } from "./court";
import { clamp, type Vec3 } from "./vec";

/** The four things a player can ask for. The shot that comes out depends on where the shuttle is met. */
export type Action = "clear" | "drop" | "smash" | "drive";

/**
 * Everything a player, human or AI, can tell the game in one step.
 * `forward` points at the net and `right` is the player's own right, whichever end they stand on.
 */
export interface PlayerInput {
  right: number;
  forward: number;
  action: Action | null;
}

export const NO_INPUT: PlayerInput = Object.freeze({ right: 0, forward: 0, action: null });

export type Family = "overhead" | "side" | "under";
export type Hand = "fore" | "back";
export type Grade = "perfect" | "good" | "early" | "late" | "miss";

export interface Stroke {
  action: Action;
  serve: boolean;
  family: Family;
  hand: Hand;
  startedAt: number;
  /** The instant the racket comes through. Contact is decided then, once. */
  hitAt: number;
  endsAt: number;
  resolved: boolean;
  /** Direction held; read again at contact, where it places the shot. */
  aim: { right: number; forward: number };
  /** Where the racket is heading while it swings, then where it met (or missed) the shuttle. */
  reachFor: Vec3;
  grade: Grade | null;
  /**
   * Set when the stroke is a dive at a low shuttle out of reach: the body is thrown at this speed until the racket
   * comes through, `far` metres in all.
   */
  dive: { vx: number; vz: number; far: number } | null;
  /** How far off the floor the stroke is played, in metres: more than 0 only for a smash that is jumped for. */
  lift: number;
}

export interface Player {
  side: Side;
  pos: Vec3;
  vel: Vec3;
  stroke: Stroke | null;
  /** Rooted until this time after a full-stretch lunge. */
  lockedUntil: number;
  /** A split step timed to the opponent's swing gives a quicker first move until this time. */
  splitUntil: number;
}

export const MOVE = { maxSpeed: 4.6, accel: 26, brake: 34, strokeSlow: 0.4, splitBoost: 1.25 } as const;
/** Players keep to their own half: off the net, and not far behind or beside the court. */
export const BOUNDS = { minDepth: 0.35, maxDepth: 7.9, maxAcross: 4.05 } as const;

export const newPlayer = (side: Side): Player => ({
  side,
  pos: { x: 0, y: 0, z: 0 },
  vel: { x: 0, y: 0, z: 0 },
  stroke: null,
  lockedUntil: 0,
  splitUntil: 0,
});

/** Velocity chases the asked direction at a limited acceleration, so stopping and turning take time. */
export function stepPlayer(p: Player, input: PlayerInput, end: End, now: number, dt: number, frozen: boolean): void {
  if (frozen) {
    p.vel.x = 0;
    p.vel.z = 0;
    return;
  }
  let r = clamp(input.right, -1, 1);
  let f = clamp(input.forward, -1, 1);
  const m = Math.hypot(r, f);
  if (m > 1) {
    r /= m;
    f /= m;
  }
  let top: number = MOVE.maxSpeed;
  if (now < p.lockedUntil) top = 0;
  else if (p.stroke && now < p.stroke.endsAt) top *= MOVE.strokeSlow;

  const dive = p.stroke && !p.stroke.resolved ? p.stroke.dive : null;
  if (dive) {
    // In the air: the feet have no say until the racket has come through.
    p.vel.x = dive.vx;
    p.vel.z = dive.vz;
  } else {
    const dvx = r * end * top - p.vel.x;
    const dvz = -f * end * top - p.vel.z;
    const dv = Math.hypot(dvx, dvz);
    const rate = (m < 0.05 || top === 0 ? MOVE.brake : MOVE.accel) * (now < p.splitUntil ? MOVE.splitBoost : 1);
    const step = rate * dt;
    if (dv <= step) {
      p.vel.x += dvx;
      p.vel.z += dvz;
    } else {
      p.vel.x += (dvx / dv) * step;
      p.vel.z += (dvz / dv) * step;
    }
  }
  p.pos.x += p.vel.x * dt;
  p.pos.z += p.vel.z * dt;

  const depth = p.pos.z * end;
  if (depth < BOUNDS.minDepth || depth > BOUNDS.maxDepth) {
    p.pos.z = clamp(depth, BOUNDS.minDepth, BOUNDS.maxDepth) * end;
    p.vel.z = 0;
  }
  if (Math.abs(p.pos.x) > BOUNDS.maxAcross) {
    p.pos.x = clamp(p.pos.x, -BOUNDS.maxAcross, BOUNDS.maxAcross);
    p.vel.x = 0;
  }
}
