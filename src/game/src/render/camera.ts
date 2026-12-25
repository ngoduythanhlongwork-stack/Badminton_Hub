import { COURT, type End } from "../sim/court";
import type { Vec3 } from "../sim/vec";

export interface CameraPose {
  position: Vec3;
  target: Vec3;
  /** Vertical field of view in degrees. */
  fovDeg: number;
}

/** Parts of the screen kept clear of the court, as fractions of its size: the scoreboard and the touch controls. */
export interface SafeArea {
  side: number;
  top: number;
  bottom: number;
}

export const safeAreaFor = (aspect: number): SafeArea =>
  aspect < 1 ? { side: 0.03, top: 0.09, bottom: 0.24 } : { side: 0.03, top: 0.1, bottom: 0.04 };

const norm = (v: Vec3): Vec3 => {
  const l = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / l, y: v.y / l, z: v.z / l };
};
const cross = (a: Vec3, b: Vec3): Vec3 => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;

/** Where a world point falls on screen: x and y from -1 to 1, or null when it is behind the camera. */
export function project(pose: CameraPose, aspect: number, p: Vec3): { x: number; y: number } | null {
  const f = norm({ x: pose.target.x - pose.position.x, y: pose.target.y - pose.position.y, z: pose.target.z - pose.position.z });
  const r = norm(cross(f, { x: 0, y: 1, z: 0 }));
  const u = cross(r, f);
  const v = { x: p.x - pose.position.x, y: p.y - pose.position.y, z: p.z - pose.position.z };
  const depth = dot(v, f);
  if (depth < 0.1) return null;
  const t = Math.tan((pose.fovDeg * Math.PI) / 360);
  return { x: dot(v, r) / (depth * t * aspect), y: dot(v, u) / (depth * t) };
}

export function projectsInside(pose: CameraPose, aspect: number, p: Vec3, safe: SafeArea = safeAreaFor(aspect)): boolean {
  const s = project(pose, aspect, p);
  if (!s) return false;
  return Math.abs(s.x) <= 1 - 2 * safe.side && s.y <= 1 - 2 * safe.top && s.y >= -1 + 2 * safe.bottom;
}

/**
 * What must always be on screen: the whole court, room behind the near baseline, and the air over the net
 * up to 3.2 m. A defensive clear peaks above that and leaves the top of the screen for a moment; its shadow
 * and landing mark stay in view.
 */
export const keyPoints = (end: End): Vec3[] => [
  { x: -COURT.halfWidth, y: 0, z: -end * COURT.halfLength },
  { x: COURT.halfWidth, y: 0, z: -end * COURT.halfLength },
  { x: -COURT.halfWidth - 0.3, y: 0, z: end * (COURT.halfLength + 0.5) },
  { x: COURT.halfWidth + 0.3, y: 0, z: end * (COURT.halfLength + 0.5) },
  { x: 0, y: 3.2, z: 0 },
  { x: 0, y: 2, z: -end * COURT.halfLength },
];

/**
 * A camera behind and above the player's end. On a wide screen it looks along the court for depth; on
 * a tall one it looks down more steeply. With the direction fixed, it takes the closest position from
 * which everything in `keyPoints` falls inside the safe area, centred between scoreboard and controls.
 */
export function fitCamera(aspect: number, end: End): CameraPose {
  const t = Math.min(1, Math.max(0, (aspect - 0.6) / 0.7));
  const mix = (portrait: number, landscape: number) => portrait + (landscape - portrait) * t;
  const pitch = (mix(44, 27) * Math.PI) / 180;
  const fovDeg = mix(56, 44);
  const forward = { x: 0, y: -Math.sin(pitch), z: -end * Math.cos(pitch) };
  const up = { x: 0, y: Math.cos(pitch), z: -end * Math.sin(pitch) };
  const safe = safeAreaFor(aspect);
  const points = keyPoints(end);
  const top = 1 - 2 * safe.top;
  const bottom = -1 + 2 * safe.bottom;

  const at = (s: number, v: number): CameraPose => {
    const position = { x: 0, y: 3 - forward.y * s + up.y * v, z: end * 6 - forward.z * s + up.z * v };
    return { position, target: { x: 0, y: position.y + forward.y, z: position.z + forward.z }, fovDeg };
  };

  for (let s = 0; s <= 45; s += 0.2) {
    let best: CameraPose | null = null;
    let bestSlack = -Infinity;
    for (let v = -10; v <= 10; v += 0.2) {
      const pose = at(s, v);
      if (pose.position.y < 2.2) continue;
      let lo = Infinity;
      let hi = -Infinity;
      let ok = true;
      for (const p of points) {
        const q = project(pose, aspect, p);
        if (!q || Math.abs(q.x) > 1 - 2 * safe.side) {
          ok = false;
          break;
        }
        lo = Math.min(lo, q.y);
        hi = Math.max(hi, q.y);
      }
      if (!ok || lo < bottom || hi > top) continue;
      const slack = Math.min(lo - bottom, top - hi);
      if (slack > bestSlack) {
        bestSlack = slack;
        best = pose;
      }
    }
    if (best) return best;
  }
  return at(45, 0);
}

/** How far the camera has tipped back to keep a high shuttle in view: 0 is the fitted pose, 1 the most it gives. */
export interface Follow {
  lift: number;
  vel: number;
}
export const createFollow = (): Follow => ({ lift: 0, vel: 0 });

/** At full lift the camera looks this much higher and has drawn back this far along its own line of sight. */
const TILT = (10 * Math.PI) / 180;
const BACK = 6;
/** A followed point is kept this far below the top of the screen, as a fraction of its height. */
export const FOLLOW_MARGIN = 0.08;

/** The fitted pose tipped back by `lift`: it looks higher and stands further away, so the near baseline stays in. */
export function lifted(base: CameraPose, lift: number): CameraPose {
  const f = norm({ x: base.target.x - base.position.x, y: base.target.y - base.position.y, z: base.target.z - base.position.z });
  const flat = Math.hypot(f.x, f.z) || 1;
  const pitch = Math.atan2(-f.y, flat) - TILT * lift;
  const g = { x: (f.x / flat) * Math.cos(pitch), y: -Math.sin(pitch), z: (f.z / flat) * Math.cos(pitch) };
  const position = { x: base.position.x - f.x * BACK * lift, y: base.position.y - f.y * BACK * lift, z: base.position.z - f.z * BACK * lift };
  return { position, target: { x: position.x + g.x, y: position.y + g.y, z: position.z + g.z }, fovDeg: base.fovDeg };
}

/** The least lift that brings every point in `points` under the top margin; 1 if even that is not enough. */
export function liftFor(base: CameraPose, aspect: number, points: Vec3[]): number {
  const top = 1 - 2 * FOLLOW_MARGIN;
  for (let lift = 0; lift < 1; lift += 0.05) {
    const pose = lifted(base, lift);
    if (points.every((p) => (project(pose, aspect, p)?.y ?? 2) <= top)) return lift;
  }
  return 1;
}

/** Moves the lift towards what is wanted without overshoot or a jump: a critically damped spring. */
export function stepFollow(f: Follow, want: number, dt: number): void {
  const omega = 7;
  const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
  const h = dt / steps;
  for (let i = 0; i < steps; i += 1) {
    const accel = omega * omega * (want - f.lift) - 2 * omega * f.vel;
    f.vel += accel * h;
    f.lift += f.vel * h;
  }
  f.lift = Math.min(1, Math.max(0, f.lift));
}
