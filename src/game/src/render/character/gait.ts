import { clamp, type Vec3 } from "../../sim/vec";

export type FootName = "L" | "R";

export interface Foot {
  /** On the floor while planted; in the air on its way to the next step otherwise. */
  pos: Vec3;
  planted: boolean;
  /** Where the current step started, and how far through it the foot is (0 to 1). */
  from: Vec3;
  t: number;
  duration: number;
}

export interface Gait {
  feet: Record<FootName, Foot>;
  /** Feet that touched down during the last `stepGait`, for the footstep sound. */
  plants: FootName[];
  /** The point under the pelvis at the last step; the body's speed is read from how it moves. */
  last: { x: number; z: number } | null;
  /** That speed, smoothed over about a tenth of a second so that a twitch is not mistaken for a run. */
  vel: { x: number; z: number };
  wasAirborne: boolean;
}

export interface GaitInput {
  /** The point on the floor under the pelvis. */
  centre: { x: number; z: number };
  /** Unit vector on the floor pointing to the character's right. */
  right: { x: number; z: number };
  /** Half the distance between the feet when standing. */
  stance: number;
  /** Half the width of the pelvis: each leg hangs from a point this far to the side of the centre. */
  hipHalf: number;
  /** The farthest a planted foot may be from the point under its hip joint before the leg can no longer reach it. */
  reach: number;
  /** Both feet are off the floor (a jump); the caller sets their height. */
  airborne: boolean;
}

/** A step is taken once a foot is this far from where it should be. Smaller shifts of weight leave the feet alone. */
const TRIGGER = 0.12;
const SIDES: FootName[] = ["L", "R"];
const ease = (t: number): number => t * t * (3 - 2 * t);

const newFoot = (): Foot => ({ pos: { x: 0, y: 0, z: 0 }, planted: true, from: { x: 0, y: 0, z: 0 }, t: 1, duration: 0.3 });

export const createGait = (): Gait => ({ feet: { L: newFoot(), R: newFoot() }, plants: [], last: null, vel: { x: 0, z: 0 }, wasAirborne: false });

/**
 * Moves the feet for one frame. A planted foot is never touched: it stays where it landed until it is lifted, which
 * is what keeps a character from sliding. A foot lifts when it has fallen behind the body, and lands ahead of it.
 */
export function stepGait(g: Gait, input: GaitInput, dt: number): void {
  const { centre, right, stance, reach, hipHalf } = input;
  const home = (f: FootName) => {
    const k = f === "L" ? -stance : stance;
    return { x: centre.x + right.x * k, z: centre.z + right.z * k };
  };
  g.plants.length = 0;

  if (!g.last) {
    for (const f of SIDES) {
      const h = home(f);
      g.feet[f].pos = { x: h.x, y: 0, z: h.z };
    }
    g.last = { ...centre };
    return;
  }
  if (dt > 0) {
    const k = 1 - Math.exp(-dt / 0.09);
    g.vel.x += ((centre.x - g.last.x) / dt - g.vel.x) * k;
    g.vel.z += ((centre.z - g.last.z) / dt - g.vel.z) * k;
  }
  const vx = g.vel.x;
  const vz = g.vel.z;
  g.last = { ...centre };
  const speed = Math.hypot(vx, vz);
  const duration = clamp(0.3 - 0.035 * speed, 0.13, 0.3);

  if (input.airborne) {
    // In a jump the feet travel with the body.
    for (const f of SIDES) {
      const h = home(f);
      const foot = g.feet[f];
      foot.planted = false;
      foot.t = 1;
      foot.pos.x = h.x;
      foot.pos.z = h.z;
    }
    g.wasAirborne = true;
    return;
  }
  if (g.wasAirborne) {
    for (const f of SIDES) {
      const foot = g.feet[f];
      foot.planted = true;
      foot.pos.y = 0;
      g.plants.push(f);
    }
    g.wasAirborne = false;
    return;
  }

  // Feet in the air keep heading for where the body will be when they come down, plus half a step.
  for (const f of SIDES) {
    const foot = g.feet[f];
    if (foot.planted) continue;
    foot.t = Math.min(1, foot.t + dt / foot.duration);
    const left = foot.duration * (1 - foot.t);
    const h = home(f);
    const tx = h.x + vx * (left + foot.duration * 0.5);
    const tz = h.z + vz * (left + foot.duration * 0.5);
    const k = ease(foot.t);
    foot.pos.x = foot.from.x + (tx - foot.from.x) * k;
    foot.pos.z = foot.from.z + (tz - foot.from.z) * k;
    foot.pos.y = Math.min(0.2, 0.05 + 0.03 * speed) * Math.sin(Math.PI * foot.t);
    if (foot.t >= 1) {
      foot.pos.y = 0;
      foot.planted = true;
      g.plants.push(f);
    }
  }

  const lift = (f: FootName) => {
    const foot = g.feet[f];
    foot.planted = false;
    foot.from = { ...foot.pos };
    foot.t = 0;
    foot.duration = duration;
  };
  /** How far a planted foot is from where a fresh step would put it. */
  const behind = (f: FootName) => {
    const h = home(f);
    return Math.hypot(g.feet[f].pos.x - (h.x + vx * duration * 0.5), g.feet[f].pos.z - (h.z + vz * duration * 0.5));
  };
  const stretched = (f: FootName) => {
    const k = f === "L" ? -hipHalf : hipHalf;
    return Math.hypot(g.feet[f].pos.x - (centre.x + right.x * k), g.feet[f].pos.z - (centre.z + right.z * k)) > reach;
  };

  if (g.feet.L.planted && g.feet.R.planted) {
    const first: FootName = behind("L") >= behind("R") ? "L" : "R";
    if (behind(first) > TRIGGER) lift(first);
  }
  // At a sprint the trailing leg runs out before the leading foot lands: both feet leave the floor, as in a run.
  for (const f of SIDES) if (g.feet[f].planted && stretched(f)) lift(f);
}
