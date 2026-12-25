import type { Action } from "../sim/player";
import { createActionQueue, type InputSource } from "./queue";

type Dir = "forward" | "back" | "left" | "right";
type Bound = Dir | Action | "pause";

export const KEYMAP: Record<string, Bound> = {
  KeyW: "forward",
  ArrowUp: "forward",
  KeyS: "back",
  ArrowDown: "back",
  KeyA: "left",
  ArrowLeft: "left",
  KeyD: "right",
  ArrowRight: "right",
  KeyI: "clear",
  KeyU: "drop",
  KeyL: "smash",
  KeyJ: "drive",
  Escape: "pause",
};

const DIRS = new Set<Bound>(["forward", "back", "left", "right"]);

export function createKeyboard(target: Window, onUse?: () => void): InputSource {
  const held = new Set<Dir>();
  const queue = createActionQueue();
  let pause = false;

  const down = (e: KeyboardEvent) => {
    const bound = KEYMAP[e.code];
    if (!bound || e.ctrlKey || e.metaKey || e.altKey) return;
    // Arrow keys would scroll the page behind the game.
    if (e.code.startsWith("Arrow")) e.preventDefault();
    onUse?.();
    if (DIRS.has(bound)) held.add(bound as Dir);
    else if (e.repeat) return;
    else if (bound === "pause") pause = true;
    else queue.push(bound as Action);
  };
  const up = (e: KeyboardEvent) => {
    const bound = KEYMAP[e.code];
    if (bound && DIRS.has(bound)) held.delete(bound as Dir);
  };
  // A key released while the window is elsewhere never sends keyup; let go of everything.
  const release = () => held.clear();
  const hidden = () => {
    if (target.document.hidden) release();
  };

  target.addEventListener("keydown", down);
  target.addEventListener("keyup", up);
  target.addEventListener("blur", release);
  target.document.addEventListener("visibilitychange", hidden);

  return {
    read() {
      let right = (held.has("right") ? 1 : 0) - (held.has("left") ? 1 : 0);
      let forward = (held.has("forward") ? 1 : 0) - (held.has("back") ? 1 : 0);
      const m = Math.hypot(right, forward);
      if (m > 1) {
        right /= m;
        forward /= m;
      }
      return { right, forward };
    },
    takeAction: queue.take,
    pausePressed() {
      const p = pause;
      pause = false;
      return p;
    },
    dispose() {
      target.removeEventListener("keydown", down);
      target.removeEventListener("keyup", up);
      target.removeEventListener("blur", release);
      target.document.removeEventListener("visibilitychange", hidden);
    },
  };
}
