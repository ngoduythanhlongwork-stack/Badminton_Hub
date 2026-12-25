// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createInput } from "../src/input";
import { createKeyboard } from "../src/input/keyboard";
import { createActionQueue } from "../src/input/queue";
import { createTouch, STICK_RADIUS } from "../src/input/touch";

const key = (type: "keydown" | "keyup", code: string, init: KeyboardEventInit = {}) =>
  window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true, cancelable: true, ...init }));
const pointer = (el: Element, type: string, pointerId: number, clientX = 0, clientY = 0) =>
  el.dispatchEvent(new PointerEvent(type, { pointerId, clientX, clientY, bubbles: true, cancelable: true }));

let root: HTMLElement;
beforeEach(() => {
  root = document.createElement("div");
  document.body.append(root);
});
afterEach(() => root.remove());

describe("action queue", () => {
  it("keeps the first press until it is taken and drops a second press in the same step", () => {
    const q = createActionQueue();
    q.push("smash");
    q.push("drop");
    expect(q.take()).toBe("smash");
    expect(q.take()).toBeNull();
  });
});

describe("keyboard", () => {
  it("keeps moving while one of two keys for the same direction is still down", () => {
    // W and the up arrow are the same order. Letting go of one hand must not stop the player.
    const k = createKeyboard(window);
    key("keydown", "KeyW");
    key("keydown", "ArrowUp");
    key("keyup", "KeyW");
    expect(k.read()).toEqual({ right: 0, forward: 1 });
    key("keyup", "ArrowUp");
    expect(k.read()).toEqual({ right: 0, forward: 0 });
    k.dispose();
  });

  it("takes the arrow keys only during a match, so the menus keep theirs", () => {
    // In the setup screen the arrows are how a keyboard user moves between the radio options.
    let inMatch = false;
    const k = createKeyboard(window, undefined, () => inMatch);
    expect(key("keydown", "ArrowRight")).toBe(true);
    key("keyup", "ArrowRight");
    inMatch = true;
    // dispatchEvent answers false when the event was cancelled.
    expect(key("keydown", "ArrowRight")).toBe(false);
    k.dispose();
  });

  it("normalises a diagonal so it is no faster than a straight line", () => {
    const k = createKeyboard(window);
    key("keydown", "KeyW");
    key("keydown", "KeyD");
    const v = k.read();
    expect(v.right).toBeCloseTo(Math.SQRT1_2, 5);
    expect(v.forward).toBeCloseTo(Math.SQRT1_2, 5);
    key("keyup", "KeyW");
    expect(k.read()).toEqual({ right: 1, forward: 0 });
    k.dispose();
  });

  it("accepts the arrow keys as well, and opposite keys cancel out", () => {
    const k = createKeyboard(window);
    key("keydown", "ArrowLeft");
    expect(k.read().right).toBe(-1);
    key("keydown", "KeyD");
    expect(k.read().right).toBe(0);
    k.dispose();
  });

  it("queues one smash for a held key, not one per key repeat", () => {
    const k = createKeyboard(window);
    key("keydown", "KeyL");
    key("keydown", "KeyL", { repeat: true });
    key("keydown", "KeyL", { repeat: true });
    expect(k.takeAction()).toBe("smash");
    expect(k.takeAction()).toBeNull();
    k.dispose();
  });

  it("keeps a press made between two reads", () => {
    const k = createKeyboard(window);
    key("keydown", "KeyI");
    key("keyup", "KeyI");
    expect(k.takeAction()).toBe("clear");
    k.dispose();
  });

  it("lets go of every key when the window loses focus", () => {
    const k = createKeyboard(window);
    key("keydown", "KeyW");
    window.dispatchEvent(new Event("blur"));
    expect(k.read()).toEqual({ right: 0, forward: 0 });
    k.dispose();
  });

  it("reports pause once per press and leaves browser shortcuts alone", () => {
    const k = createKeyboard(window);
    key("keydown", "Escape");
    expect(k.pausePressed()).toBe(true);
    expect(k.pausePressed()).toBe(false);
    key("keydown", "KeyL", { ctrlKey: true });
    expect(k.takeAction()).toBeNull();
    k.dispose();
  });
});

describe("touch", () => {
  it("moves with the stick and hits with a second finger at the same time", () => {
    const t = createTouch(root);
    const zone = root.querySelector(".sn-stick-zone")!;
    pointer(zone, "pointerdown", 1, 100, 500);
    pointer(zone, "pointermove", 1, 100 + 40, 500);
    expect(t.read().right).toBeGreaterThan(0.9);
    expect(t.read().forward).toBeCloseTo(0, 5);

    pointer(root.querySelector('[data-action="smash"]')!, "pointerdown", 2, 700, 500);
    expect(t.takeAction()).toBe("smash");
    expect(t.read().right).toBeGreaterThan(0.9);
    t.dispose();
  });

  it("pushes up for forward and never exceeds full speed", () => {
    const t = createTouch(root);
    const zone = root.querySelector(".sn-stick-zone")!;
    pointer(zone, "pointerdown", 1, 100, 500);
    pointer(zone, "pointermove", 1, 100 + STICK_RADIUS * 3, 500 - STICK_RADIUS * 3);
    const v = t.read();
    expect(v.forward).toBeGreaterThan(0);
    expect(Math.hypot(v.right, v.forward)).toBeCloseTo(1, 5);
    t.dispose();
  });

  it("stops when the finger lifts or the browser cancels the touch", () => {
    const t = createTouch(root);
    const zone = root.querySelector(".sn-stick-zone")!;
    pointer(zone, "pointerdown", 1, 100, 500);
    pointer(zone, "pointermove", 1, 140, 500);
    pointer(zone, "pointercancel", 1);
    expect(t.read()).toEqual({ right: 0, forward: 0 });
    pointer(zone, "pointerdown", 3, 100, 500);
    pointer(zone, "pointermove", 3, 60, 500);
    pointer(zone, "pointerup", 3);
    expect(t.read()).toEqual({ right: 0, forward: 0 });
    t.dispose();
  });

  it("ignores a second finger in the stick zone and a tiny wobble of the thumb", () => {
    const t = createTouch(root);
    const zone = root.querySelector(".sn-stick-zone")!;
    pointer(zone, "pointerdown", 1, 100, 500);
    pointer(zone, "pointerdown", 2, 300, 500);
    pointer(zone, "pointermove", 2, 380, 500);
    expect(t.read()).toEqual({ right: 0, forward: 0 });
    pointer(zone, "pointermove", 1, 103, 500);
    expect(t.read()).toEqual({ right: 0, forward: 0 });
    t.dispose();
  });

  it("has a button for each of the four shots, labelled in Vietnamese", () => {
    const t = createTouch(root);
    const labels = [...root.querySelectorAll(".sn-pad")].map((b) => b.textContent);
    expect(labels).toEqual(["Phông", "Bỏ nhỏ", "Ngang", "Đập"]);
    t.dispose();
  });
});

describe("combined input", () => {
  it("follows whichever device was used last", () => {
    const modes: string[] = [];
    const input = createInput(root, (m) => modes.push(m));
    expect(input.mode()).toBe("keyboard");
    // In keyboard mode the stick and pads are hidden, so the way back has to be a finger anywhere on the screen.
    document.body.dispatchEvent(new PointerEvent("pointerdown", { pointerId: 1, pointerType: "mouse", bubbles: true }));
    expect(input.mode()).toBe("keyboard");
    document.body.dispatchEvent(new PointerEvent("pointerdown", { pointerId: 2, pointerType: "touch", bubbles: true }));
    expect(input.mode()).toBe("touch");
    pointer(root.querySelector('[data-action="clear"]')!, "pointerdown", 3);
    expect(input.sample().action).toBe("clear");
    key("keydown", "KeyD");
    expect(input.mode()).toBe("keyboard");
    expect(input.sample()).toEqual({ right: 1, forward: 0, action: null });
    expect(modes).toEqual(["touch", "keyboard"]);
    input.dispose();
  });
});
