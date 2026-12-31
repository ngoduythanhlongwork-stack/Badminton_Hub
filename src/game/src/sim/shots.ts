import type { LaunchSpec } from "./ballistics";

export type ShotType = "clear" | "drop" | "smash" | "drive" | "net" | "lift" | "serveHigh" | "serveShort";

export interface ShotProfile {
  launch: LaunchSpec;
  /** Default landing distance past the net, in metres. */
  depth: number;
  /** How far the held direction moves the landing point along the court. */
  depthAim: number;
  /** Seconds after contact before the player can swing again. */
  recovery: number;
  /** Multiplier on the landing spread: soft shots are placed more tightly. */
  spread: number;
}

export const SHOTS: Record<ShotType, ShotProfile> = {
  clear: { launch: { mode: "angle", elevationDeg: 41 }, depth: 5.9, depthAim: 0.45, recovery: 0.3, spread: 1 },
  lift: { launch: { mode: "angle", elevationDeg: 58, deep: { elevationDeg: 44, from: 1.5, to: 5.5 }, margin: 0.15 }, depth: 5.8, depthAim: 0.5, recovery: 0.28, spread: 1 },
  drop: { launch: { mode: "flat", margin: 0.15 }, depth: 2.1, depthAim: 0.5, recovery: 0.26, spread: 0.6 },
  net: { launch: { mode: "flat", margin: 0.12 }, depth: 0.75, depthAim: 0.25, recovery: 0.22, spread: 0.45 },
  smash: { launch: { mode: "speed", speed: 46, margin: 0.1 }, depth: 4.6, depthAim: 1.2, recovery: 0.4, spread: 1 },
  drive: { launch: { mode: "speed", speed: 34, margin: 0.1, flatten: { over: 0.5, speed: 44 } }, depth: 5.7, depthAim: 0.7, recovery: 0.24, spread: 1 },
  serveHigh: { launch: { mode: "angle", elevationDeg: 50 }, depth: 6.1, depthAim: 0.3, recovery: 0.3, spread: 0.6 },
  serveShort: { launch: { mode: "flat", margin: 0.12 }, depth: 2.33, depthAim: 0.2, recovery: 0.3, spread: 0.45 },
};
