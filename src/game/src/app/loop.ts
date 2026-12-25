import { DT } from "../sim/shuttle";

/**
 * Turns uneven frame times into fixed simulation steps. A long gap (a hidden tab, a stalled frame) is
 * capped at `maxSteps` and the rest is thrown away, so the match never fast-forwards to catch up.
 */
export function createStepper(step: () => void, opts: { dt?: number; maxSteps?: number } = {}) {
  const dt = opts.dt ?? DT;
  let maxSteps = opts.maxSteps ?? 8;
  let acc = 0;
  return {
    advance(elapsedSeconds: number): number {
      acc += Math.max(0, elapsedSeconds);
      let n = 0;
      while (acc >= dt - 1e-9 && n < maxSteps) {
        step();
        acc -= dt;
        n += 1;
      }
      if (acc >= dt) acc = 0;
      return n;
    },
    /** How far into the next step the clock is, from 0 to 1. */
    alpha: (): number => Math.min(1, Math.max(0, acc / dt)),
    setMaxSteps(n: number): void {
      maxSteps = n;
    },
  };
}
