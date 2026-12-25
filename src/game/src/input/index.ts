import type { PlayerInput } from "../sim/player";
import { createKeyboard } from "./keyboard";
import { createTouch } from "./touch";

export type InputMode = "keyboard" | "touch";

/**
 * Keyboard and touch feed one `PlayerInput`. The mode follows whichever was used last: a mapped key shows the
 * keyboard hints, a finger anywhere on the screen brings the touch controls back.
 */
export function createInput(touchRoot: HTMLElement, onMode?: (mode: InputMode) => void, inMatch: () => boolean = () => true) {
  const view = touchRoot.ownerDocument.defaultView!;
  let mode: InputMode = view.matchMedia?.("(pointer: coarse)").matches ? "touch" : "keyboard";
  const set = (next: InputMode) => {
    if (next === mode) return;
    mode = next;
    onMode?.(mode);
  };
  const keyboard = createKeyboard(view, () => set("keyboard"), inMatch);
  const touch = createTouch(touchRoot, () => set("touch"));
  // The stick and pads are hidden in keyboard mode, so they cannot be what switches back to touch.
  const finger = (e: PointerEvent) => {
    if (e.pointerType === "touch") set("touch");
  };
  view.addEventListener("pointerdown", finger, true);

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
      view.removeEventListener("pointerdown", finger, true);
      keyboard.dispose();
      touch.dispose();
    },
  };
}
