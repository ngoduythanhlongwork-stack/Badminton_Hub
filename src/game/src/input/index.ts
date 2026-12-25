import type { PlayerInput } from "../sim/player";
import { createKeyboard } from "./keyboard";
import { createTouch } from "./touch";

export type InputMode = "keyboard" | "touch";

/** Keyboard and touch feed one `PlayerInput`. The mode follows whichever was used last. */
export function createInput(touchRoot: HTMLElement, onMode?: (mode: InputMode) => void) {
  const view = touchRoot.ownerDocument.defaultView!;
  let mode: InputMode = view.matchMedia?.("(pointer: coarse)").matches ? "touch" : "keyboard";
  const set = (next: InputMode) => {
    if (next === mode) return;
    mode = next;
    onMode?.(mode);
  };
  const keyboard = createKeyboard(view, () => set("keyboard"));
  const touch = createTouch(touchRoot, () => set("touch"));

  return {
    sample(): PlayerInput {
      const k = keyboard.read();
      const t = touch.read();
      const move = k.right !== 0 || k.forward !== 0 ? k : t;
      return { right: move.right, forward: move.forward, action: keyboard.takeAction() ?? touch.takeAction() };
    },
    pausePressed: (): boolean => {
      const k = keyboard.pausePressed();
      const t = touch.pausePressed();
      return k || t;
    },
    mode: (): InputMode => mode,
    dispose() {
      keyboard.dispose();
      touch.dispose();
    },
  };
}
