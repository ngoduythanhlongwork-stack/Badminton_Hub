import { DT, newShuttle, stepShuttle } from "./shuttle";
import { clamp, lerp, lerp3, type Vec3 } from "./vec";

/** Spacing of the stored path samples, in simulation steps. */
const SAMPLE_EVERY = 2;
export const PATH_DT = DT * SAMPLE_EVERY;
const MAX_FLIGHT = 8;

export interface Flight {
  landing: Vec3;
  /** Seconds from the start of the prediction to touchdown. */
  time: number;
  peak: number;
  /** Height above the tape at the net plane; negative when the net stops it; null when it never gets there. */
  netClearance: number | null;
  /** Positions every `PATH_DT` seconds, starting at time 0. */
  path: Vec3[];
}

/** Runs the same physics step the match uses, so a prediction made at the moment of a hit is exact. */
export function predictFlight(pos: Vec3, vel: Vec3, net = true): Flight {
  const s = newShuttle(pos);
  s.vel = { ...vel };
  s.state = "flying";
  const path: Vec3[] = [{ ...s.pos }];
  let peak = s.pos.y;
  let steps = 0;
  const maxSteps = Math.round(MAX_FLIGHT / DT);
  while (s.state === "flying" && steps < maxSteps) {
    stepShuttle(s, DT, net);
    steps += 1;
    if (s.pos.y > peak) peak = s.pos.y;
    if (steps % SAMPLE_EVERY === 0 || s.state !== "flying") path.push({ ...s.pos });
  }
  return { landing: { ...s.pos }, time: steps * DT, peak, netClearance: s.netClearance, path };
}

/** Position `t` seconds into a predicted flight; before 0 it is the start, after touchdown the landing point. */
export function sampleFlight(f: Flight, t: number): Vec3 {
  if (t <= 0) return f.path[0]!;
  if (t >= f.time) return f.landing;
  const i = t / PATH_DT;
  const lo = Math.floor(i);
  const a = f.path[Math.min(lo, f.path.length - 1)]!;
  const b = f.path[Math.min(lo + 1, f.path.length - 1)]!;
  return lerp3(a, b, i - lo);
}

export type LaunchSpec =
  /**
   * Fixed elevation, speed solved for the distance: the high shots. With `deep`, the elevation comes down the
   * further from the net the shot is struck, from `elevationDeg` at `from` metres to `deep.elevationDeg` at `to`:
   * a shot sent the length of the court at a steep angle goes to the roof and hangs there. With `margin`, a shot
   * that would not clear the tape by that much is struck steeper until it does: one dug out right under the net.
   */
  | { mode: "angle"; elevationDeg: number; deep?: { elevationDeg: number; from: number; to: number }; margin?: number }
  /** The lowest arc that still clears the tape by `margin`: the soft shots. */
  | { mode: "flat"; margin: number }
  /**
   * Top speed, elevation solved for the distance; pace comes off if the net is in the way: the hard shots. With
   * `flatten`, a shot that would cross more than `over` above the tape is struck harder, up to `speed`, until it
   * does not: from the back of the court a flat shot needs more pace than from the middle.
   */
  | { mode: "speed"; speed: number; margin: number; flatten?: { over: number; speed: number } };

const RAD = Math.PI / 180;
/** A hard shot that would hit the net is tried this much steeper at a time, and never steeper than `MAX_RISE`. */
const RISE = 8 * RAD;
const MAX_RISE = 86 * RAD;
const MAX_STEPS = Math.round(MAX_FLIGHT / DT);

function velocity(dirX: number, dirZ: number, speed: number, elevation: number): Vec3 {
  const h = Math.cos(elevation) * speed;
  return { x: dirX * h, y: Math.sin(elevation) * speed, z: dirZ * h };
}

/**
 * How far along its line a shuttle struck this way comes down, with no net in the way. One shot is solved by
 * flying a few hundred of these on the step the racket meets the shuttle, so they keep no path.
 */
function reach(from: Vec3, dirX: number, dirZ: number, speed: number, elevation: number): number {
  const s = newShuttle(from);
  s.vel = velocity(dirX, dirZ, speed, elevation);
  s.state = "flying";
  for (let i = 0; i < MAX_STEPS && s.state === "flying"; i += 1) stepShuttle(s, DT, false);
  return (s.pos.x - from.x) * dirX + (s.pos.z - from.z) * dirZ;
}

function speedFor(from: Vec3, dirX: number, dirZ: number, distance: number, elevation: number): number {
  let lo = 0.5;
  let hi = 140;
  for (let i = 0; i < 22; i += 1) {
    const mid = (lo + hi) / 2;
    if (reach(from, dirX, dirZ, mid, elevation) < distance) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** `halvings` sets how finely: 22 for the shot that is played, fewer for one that is only being tried. */
function elevationFor(from: Vec3, dirX: number, dirZ: number, distance: number, speed: number, halvings = 22): number {
  let lo = -80 * RAD;
  let hi = 28 * RAD;
  for (let i = 0; i < halvings; i += 1) {
    const mid = (lo + hi) / 2;
    if (reach(from, dirX, dirZ, speed, mid) < distance) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** Height above the tape where a shuttle struck this way crosses the net; null when it comes down before it. */
function crossing(from: Vec3, vel: Vec3): number | null {
  const s = newShuttle(from);
  s.vel = { ...vel };
  s.state = "flying";
  for (let i = 0; i < MAX_STEPS && s.state === "flying" && s.netClearance === null; i += 1) stepShuttle(s, DT);
  return s.netClearance;
}

const clears = (from: Vec3, vel: Vec3, margin: number): boolean => {
  const c = crossing(from, vel);
  return c === null || c >= margin;
};

/** The soft shots try arcs this far apart, from `FLAT_FROM` degrees up. */
const FLAT_STEP = 2;
const FLAT_FROM = -10;
const FLAT_ARCS = 46;
/** Of those, only every `FLAT_STRIDE`th is tried at first. */
const FLAT_STRIDE = 5;

/**
 * The launch velocity that carries the shuttle from `from` to `target` under the real flight model.
 * It only chooses the first instant; after that the physics step alone moves the shuttle.
 */
export function solveLaunch(from: Vec3, target: Vec3, spec: LaunchSpec): Vec3 {
  const dx = target.x - from.x;
  const dz = target.z - from.z;
  const distance = Math.max(0.2, Math.hypot(dx, dz));
  const dirX = dx / distance;
  const dirZ = dz / distance;

  if (spec.mode === "angle") {
    const deep = spec.deep;
    const far = deep ? clamp((Math.abs(from.z) - deep.from) / (deep.to - deep.from), 0, 1) : 0;
    let e = (deep ? lerp(spec.elevationDeg, deep.elevationDeg, far) : spec.elevationDeg) * RAD;
    const pace = speedFor(from, dirX, dirZ, distance, e);
    let vel = velocity(dirX, dirZ, pace, e);
    const margin = spec.margin;
    if (margin === undefined) return vel;
    // Struck low right under the tape, the usual angle does not get over it: steeper, a little at a time, until it
    // does. The pace stays what the usual angle asked for: to carry as deep at a steeper angle the shuttle would have
    // to leave the racket several times faster and go to the roof, so it comes down shorter instead.
    for (let over = crossing(from, vel); e < MAX_RISE && (over === null || over < margin); over = crossing(from, vel)) {
      e = Math.min(MAX_RISE, e + RISE / 2);
      vel = velocity(dirX, dirZ, Math.min(pace, speedFor(from, dirX, dirZ, distance, e)), e);
    }
    return vel;
  }

  if (spec.mode === "flat") {
    // The lowest of the arcs that reaches the spot and clears the tape. An arc is a whole search for its pace, so
    // they are not tried one after the other: every fifth, and then the four below the first of those that works.
    // The arcs that work are one unbroken run (too low goes into the net or cannot reach, far too high cannot reach
    // either), so this finds the same arc as trying each would.
    const arc = (i: number): Vec3 | null => {
      const e = (FLAT_FROM + FLAT_STEP * i) * RAD;
      const speed = speedFor(from, dirX, dirZ, distance, e);
      return speed >= 139 ? null : velocity(dirX, dirZ, speed, e);
    };
    for (let i = 0; i < FLAT_ARCS; i += FLAT_STRIDE) {
      const vel = arc(i);
      if (!vel || !clears(from, vel, spec.margin)) continue;
      let lowest = vel;
      for (let j = i - 1; j > i - FLAT_STRIDE && j >= 0; j -= 1) {
        const lower = arc(j);
        if (!lower || !clears(from, lower, spec.margin)) break;
        lowest = lower;
      }
      return lowest;
    }
    // None of the arcs tried works: the run of those that do, if there is one, lies between two of them. If there
    // is none at all, the steepest arc that reaches the spot is the nearest thing to it.
    let steepest: Vec3 | null = null;
    for (let i = 0; i < FLAT_ARCS; i += 1) {
      const vel = arc(i);
      if (!vel) continue;
      steepest = vel;
      if (i % FLAT_STRIDE !== 0 && clears(from, vel, spec.margin)) return vel;
    }
    return steepest ?? velocity(dirX, dirZ, 10, 45 * RAD);
  }

  const struck = (speed: number, halvings?: number): Vec3 =>
    velocity(dirX, dirZ, speed, elevationFor(from, dirX, dirZ, distance, speed, halvings));
  const flat = spec.flatten;
  let vel = struck(spec.speed);
  const over = crossing(from, vel);
  if (over !== null && over < spec.margin) {
    // Struck from too low or too far back, a full-pace shot to that spot would go into the net. It is sent up more
    // steeply, with no more pace than still finds the spot, and no more steeply than it takes to clear the tape:
    // however low it is struck from, the answer is the flattest shot that gets over, never a lob. The arcs are
    // tried `RISE` apart, and the least steep one is then found by halving between the first that clears and the
    // one below it.
    const pace = Math.max(spec.speed, flat?.speed ?? 0);
    const lifted = (e: number): Vec3 => velocity(dirX, dirZ, Math.min(pace, speedFor(from, dirX, dirZ, distance, e)), e);
    let lo = Math.atan2(vel.y, Math.hypot(vel.x, vel.z));
    let hi = lo;
    do {
      hi = Math.min(MAX_RISE, hi + RISE);
      vel = lifted(hi);
      if (clears(from, vel, spec.margin)) break;
      lo = hi;
    } while (hi < MAX_RISE);
    for (let i = 0; i < 3 && lo < hi; i += 1) {
      const mid = (lo + hi) / 2;
      const tried = lifted(mid);
      if (clears(from, tried, spec.margin)) {
        hi = mid;
        vel = tried;
      } else lo = mid;
    }
    return vel;
  }
  // Only a shot that has to be sent upwards floats. One struck level or downwards from above the tape is as flat
  // as it can be already, and more pace would only make a smash of it.
  const floats = (v: Vec3): boolean => {
    if (v.y <= 0) return false;
    const c = crossing(from, v);
    return c !== null && c > flat!.over;
  };
  if (flat && flat.speed > spec.speed && floats(vel)) {
    // The harder it is struck, the lower it crosses: find the least pace that takes it over at `flat.over`.
    let lo = spec.speed;
    let hi = flat.speed;
    for (let i = 0; i < 5; i += 1) {
      const mid = (lo + hi) / 2;
      if (floats(struck(mid, 12))) lo = mid;
      else hi = mid;
    }
    // `hi` no longer floats, unless even the top pace does: then it is the top pace.
    vel = struck(hi);
    if (!clears(from, vel, spec.margin)) vel = struck(lo);
  }
  return vel;
}
