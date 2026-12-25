// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { FORMATS } from "../src/sim/rules";
import { createWorld } from "../src/sim/world";
import { createHud } from "../src/ui/hud";

describe("the timing call-out", () => {
  const setup = () => {
    const root = document.createElement("div");
    Object.defineProperty(root, "clientWidth", { value: 390 });
    document.body.append(root);
    const hud = createHud(root, "A");
    const w = createWorld({ format: FORMATS.quick, seed: 1, firstServer: "A" });
    const callout = root.querySelector<HTMLElement>(".sn-callout")!;
    return { hud, w, callout };
  };
  const hit = { type: "hit", side: "A", shot: "clear", grade: "perfect", speed: 20, at: { x: 0, y: 2, z: 3 } } as const;

  it("follows the player's head, so it cannot sit on top of the opponent", () => {
    const { hud, w, callout } = setup();
    hud.onEvent(hit, w);
    hud.anchorCallout({ x: 200, y: 420 });
    expect(callout.textContent).toBe("Chuẩn!");
    expect(callout.classList.contains("is-anchored")).toBe(true);
    expect(callout.style.left).toBe("200px");
    expect(callout.style.top).toBe("420px");
  });

  it("stays on screen when the player is at the edge", () => {
    const { hud, w, callout } = setup();
    hud.onEvent(hit, w);
    hud.anchorCallout({ x: 4, y: 420 });
    expect(callout.style.left).toBe("80px");
    hud.anchorCallout({ x: 388, y: 420 });
    expect(callout.style.left).toBe("310px");
  });

  it("goes back under the scoreboard when nothing is drawn to anchor it to", () => {
    const { hud, w, callout } = setup();
    hud.onEvent(hit, w);
    hud.anchorCallout({ x: 200, y: 420 });
    hud.anchorCallout(null);
    expect(callout.classList.contains("is-anchored")).toBe(false);
    expect(callout.style.left).toBe("");
  });

  it("says nothing about the opponent's shots", () => {
    const { hud, w, callout } = setup();
    hud.onEvent({ ...hit, side: "B" }, w);
    expect(callout.textContent).toBe("");
  });
});
