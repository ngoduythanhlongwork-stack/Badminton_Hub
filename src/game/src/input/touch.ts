import type { Action } from "../sim/player";
import { createActionQueue, type InputSource } from "./queue";

/** How far, in CSS pixels, the thumb travels for full speed. */
export const STICK_RADIUS = 44;
const DEAD_ZONE = 0.12;

const BUTTONS: Array<{ action: Action; label: string }> = [
  { action: "clear", label: "Phông" },
  { action: "drop", label: "Bỏ nhỏ" },
  { action: "drive", label: "Ngang" },
  { action: "smash", label: "Đập" },
];

/**
 * A movement stick that appears where the left thumb lands, and four shot buttons under the right
 * thumb. Each tracks its own pointer, so moving and hitting at once both register.
 */
export function createTouch(root: HTMLElement, onUse?: () => void): InputSource {
  const doc = root.ownerDocument;
  const queue = createActionQueue();
  let pause = false;
  let stickPointer: number | null = null;
  let origin = { x: 0, y: 0 };
  let value = { right: 0, forward: 0 };

  const zone = doc.createElement("div");
  zone.className = "sn-stick-zone";
  const base = doc.createElement("div");
  base.className = "sn-stick-base";
  const knob = doc.createElement("div");
  knob.className = "sn-stick-knob";
  base.append(knob);
  zone.append(base);

  const pads = doc.createElement("div");
  pads.className = "sn-pads";
  for (const b of BUTTONS) {
    const el = doc.createElement("button");
    el.type = "button";
    el.className = `sn-pad sn-pad-${b.action}`;
    el.dataset.action = b.action;
    el.textContent = b.label;
    el.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      onUse?.();
      queue.push(b.action);
      el.classList.add("is-down");
    });
    for (const type of ["pointerup", "pointercancel", "pointerleave"] as const) {
      el.addEventListener(type, () => el.classList.remove("is-down"));
    }
    pads.append(el);
  }

  const pauseBtn = doc.createElement("button");
  pauseBtn.type = "button";
  pauseBtn.className = "sn-pause-btn";
  pauseBtn.setAttribute("aria-label", "Tạm dừng");
  pauseBtn.textContent = "II";
  pauseBtn.addEventListener("click", () => {
    pause = true;
  });

  root.append(zone, pads, pauseBtn);

  const place = () => {
    knob.style.transform = `translate(${value.right * STICK_RADIUS}px, ${-value.forward * STICK_RADIUS}px)`;
  };
  const letGo = () => {
    stickPointer = null;
    value = { right: 0, forward: 0 };
    base.classList.remove("is-active");
    place();
  };

  zone.addEventListener("pointerdown", (e) => {
    if (stickPointer !== null) return;
    e.preventDefault();
    onUse?.();
    stickPointer = e.pointerId;
    origin = { x: e.clientX, y: e.clientY };
    const box = zone.getBoundingClientRect();
    base.style.left = `${e.clientX - box.left}px`;
    base.style.top = `${e.clientY - box.top}px`;
    base.classList.add("is-active");
    try {
      // Keeps the stick alive when the thumb slides out of the zone.
      zone.setPointerCapture(e.pointerId);
    } catch {
      // The pointer is already gone; the stick simply ends with pointerup.
    }
  });
  zone.addEventListener("pointermove", (e) => {
    if (e.pointerId !== stickPointer) return;
    let right = (e.clientX - origin.x) / STICK_RADIUS;
    let forward = -(e.clientY - origin.y) / STICK_RADIUS;
    const m = Math.hypot(right, forward);
    if (m > 1) {
      right /= m;
      forward /= m;
    }
    value = m < DEAD_ZONE ? { right: 0, forward: 0 } : { right, forward };
    place();
  });
  const end = (e: PointerEvent) => {
    if (e.pointerId === stickPointer) letGo();
  };
  zone.addEventListener("pointerup", end);
  zone.addEventListener("pointercancel", end);
  zone.addEventListener("lostpointercapture", end);
  const view = doc.defaultView;
  const hidden = () => {
    if (doc.hidden) letGo();
  };
  view?.addEventListener("blur", letGo);
  doc.addEventListener("visibilitychange", hidden);

  return {
    read: () => ({ ...value }),
    takeAction: queue.take,
    pausePressed() {
      const p = pause;
      pause = false;
      return p;
    },
    dispose() {
      view?.removeEventListener("blur", letGo);
      doc.removeEventListener("visibilitychange", hidden);
      zone.remove();
      pads.remove();
      pauseBtn.remove();
    },
  };
}
