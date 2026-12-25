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

/**
 * `capturing` says whether the game currently owns the arrow keys (a match is being played). Outside a match they
 * are left alone, because the menus' radio groups are moved through with them.
 */
export function createKeyboard(target: Window, onUse?: () => void, capturing: () => boolean = () => true): InputSource {
  // Keys, not directions: with W and ArrowUp both down, letting go of one must not stop the player.
  const held = new Set<string>();
  const going = (dir: Dir): boolean => {
    for (const code of held) if (KEYMAP[code] === dir) return true;
    return false;
  };
  const queue = createActionQueue();
  let pause = false;

  const down = (e: KeyboardEvent) => {
    const bound = KEYMAP[e.code];
    if (!bound || e.ctrlKey || e.metaKey || e.altKey) return;
    // Arrow keys would scroll the page behind the game.
    if (e.code.startsWith("Arrow") && capturing()) e.preventDefault();
    onUse?.();
    if (DIRS.has(bound)) held.add(e.code);
    else if (e.repeat) return;
    else if (bound === "pause") pause = true;
    else queue.push(bound as Action);
  };
  const up = (e: KeyboardEvent) => {
    const bound = KEYMAP[e.code];
    if (bound && DIRS.has(bound)) held.delete(e.code);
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
      let right = (going("right") ? 1 : 0) - (going("left") ? 1 : 0);
      let forward = (going("forward") ? 1 : 0) - (going("back") ? 1 : 0);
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
