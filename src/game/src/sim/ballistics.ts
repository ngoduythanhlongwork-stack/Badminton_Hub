import { DT, newShuttle, stepShuttle } from "./shuttle";
import { lerp3, type Vec3 } from "./vec";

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
  /** Fixed elevation, speed solved for the distance: the high shots. */
  | { mode: "angle"; elevationDeg: number }
  /** The lowest arc that still clears the tape by `margin`: the soft shots. */
  | { mode: "flat"; margin: number }
  /** Top speed, elevation solved for the distance; pace comes off if the net is in the way: the hard shots. */
  | { mode: "speed"; speed: number; margin: number };

const RAD = Math.PI / 180;

function velocity(dirX: number, dirZ: number, speed: number, elevation: number): Vec3 {
  const h = Math.cos(elevation) * speed;
  return { x: dirX * h, y: Math.sin(elevation) * speed, z: dirZ * h };
}

function reach(from: Vec3, dirX: number, dirZ: number, speed: number, elevation: number): number {
  const f = predictFlight(from, velocity(dirX, dirZ, speed, elevation), false);
  return (f.landing.x - from.x) * dirX + (f.landing.z - from.z) * dirZ;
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

function elevationFor(from: Vec3, dirX: number, dirZ: number, distance: number, speed: number): number {
  let lo = -80 * RAD;
  let hi = 28 * RAD;
  for (let i = 0; i < 22; i += 1) {
    const mid = (lo + hi) / 2;
    if (reach(from, dirX, dirZ, speed, mid) < distance) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

const clears = (from: Vec3, vel: Vec3, margin: number): boolean => {
  const c = predictFlight(from, vel).netClearance;
  return c === null || c >= margin;
};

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
    const e = spec.elevationDeg * RAD;
    return velocity(dirX, dirZ, speedFor(from, dirX, dirZ, distance, e), e);
  }

  if (spec.mode === "flat") {
    let best: Vec3 | null = null;
    for (let deg = -10; deg <= 80; deg += 2) {
      const e = deg * RAD;
      const speed = speedFor(from, dirX, dirZ, distance, e);
      if (speed >= 139) continue;
      const vel = velocity(dirX, dirZ, speed, e);
      best = vel;
      if (clears(from, vel, spec.margin)) return vel;
    }
    return best ?? velocity(dirX, dirZ, 10, 45 * RAD);
  }

  // Struck from too low or too far back, a full-pace shot to that spot would go into the net. The
  // player takes pace off until the arc to the same spot clears the tape.
  let vel = velocity(dirX, dirZ, spec.speed, elevationFor(from, dirX, dirZ, distance, spec.speed));
  for (let k = 0.92; k >= 0.4 && !clears(from, vel, spec.margin); k -= 0.08) {
    const speed = spec.speed * k;
    vel = velocity(dirX, dirZ, speed, elevationFor(from, dirX, dirZ, distance, speed));
  }
  return vel;
}
