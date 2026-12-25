import type { Action } from "../sim/player";

export interface InputSource {
  read: () => { right: number; forward: number };
  /** The shot asked for since the last call, if any. */
  takeAction: () => Action | null;
  /** True once for each press of pause. */
  pausePressed: () => boolean;
  dispose: () => void;
}

/**
 * Holds one press until the simulation takes it. A press between two steps is never lost, and a
 * second press before the first is taken is dropped: one stroke per step.
 */
export function createActionQueue() {
  let held: Action | null = null;
  return {
    push(a: Action): void {
      if (held === null) held = a;
    },
    take(): Action | null {
      const a = held;
      held = null;
      return a;
    },
  };
}
