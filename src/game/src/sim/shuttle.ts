import { COURT, netHeightAt } from "./court";
import type { Vec3 } from "./vec";

/** The simulation advances in fixed steps, whatever the frame rate. */
export const DT = 1 / 120;
export const GRAVITY = 9.81;
/** A feather shuttle falls at about this speed. Everything typical of its flight follows from this number. */
export const TERMINAL_SPEED = 6.8;
const DRAG = GRAVITY / (TERMINAL_SPEED * TERMINAL_SPEED);

/** How close under the tape a shuttle can clip the net and still tumble over. */
const TAPE = 0.03;

export interface Shuttle {
  pos: Vec3;
  vel: Vec3;
  state: "held" | "flying" | "down";
  /** True once this flight has hit the net below the tape. */
  touchedNet: boolean;
  /** Height above the tape where this flight crossed the net plane; negative if it struck the net. */
  netClearance: number | null;
}

export const newShuttle = (pos: Vec3): Shuttle => ({
  pos: { ...pos },
  vel: { x: 0, y: 0, z: 0 },
  state: "held",
  touchedNet: false,
  netClearance: null,
});

export type StepResult = "none" | "net" | "landed";

/**
 * One step of flight. Drag grows with the square of the speed, which is why a shuttle leaves the racket
 * very fast, slows hard and drops almost straight down. The drag term is applied implicitly so that a
 * smash stays stable at this step size.
 */
export function stepShuttle(s: Shuttle, dt: number, net = true): StepResult {
  if (s.state !== "flying") return "none";
  const { pos, vel } = s;
  const speed = Math.hypot(vel.x, vel.y, vel.z);
  const damp = 1 / (1 + DRAG * speed * dt);
  vel.x *= damp;
  vel.y = vel.y * damp - GRAVITY * dt;
  vel.z *= damp;

  const px = pos.x;
  const py = pos.y;
  const pz = pos.z;
  pos.x += vel.x * dt;
  pos.y += vel.y * dt;
  pos.z += vel.z * dt;

  let result: StepResult = "none";

  if (net && pz !== 0 && pz * pos.z <= 0 && pz !== pos.z) {
    const t = pz / (pz - pos.z);
    const cx = px + (pos.x - px) * t;
    const cy = py + (pos.y - py) * t;
    if (Math.abs(cx) <= COURT.halfWidth + 0.05) {
      const top = netHeightAt(cx);
      s.netClearance = cy - top;
      if (cy < top && cy > 0) {
        if (cy >= top - TAPE) {
          // Clipped the tape: it loses most of its pace and tumbles over.
          vel.x *= 0.3;
          vel.y *= 0.3;
          vel.z *= 0.3;
        } else {
          s.touchedNet = true;
          pos.x = cx;
          pos.y = cy;
          pos.z = Math.sign(pz) * 0.03;
          vel.x *= 0.15;
          vel.y = Math.min(vel.y, 0) * 0.3;
          vel.z *= -0.15;
          result = "net";
        }
      }
    }
  }

  if (pos.y <= 0) {
    const dy = py - pos.y;
    const t = dy > 1e-9 ? py / dy : 1;
    if (result !== "net") {
      pos.x = px + (pos.x - px) * t;
      pos.z = pz + (pos.z - pz) * t;
    }
    pos.y = 0;
    vel.x = 0;
    vel.y = 0;
    vel.z = 0;
    s.state = "down";
    return "landed";
  }
  return result;
}
