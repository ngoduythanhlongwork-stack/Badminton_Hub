// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { FORMATS } from "../src/sim/rules";
import { createWorld } from "../src/sim/world";
import { createHud, guideTable } from "../src/ui/hud";

describe("the timing call-out", () => {
  const setup = () => {
    const root = document.createElement("div");
    Object.defineProperty(root, "clientWidth", { value: 390 });
    document.body.append(root);
    const hud = createHud(root, "A");
    const w = createWorld({ format: FORMATS.quick, seed: 1, firstServer: "A" });
    const callout = root.querySelector<HTMLElement>(".sn-callout")!;
    return { hud, w, callout, root };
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

  it("names a dive that got to the shuttle for what it was", () => {
    const { hud, w, callout } = setup();
    const stroke = { action: "clear", serve: false, family: "under", hand: "fore", startedAt: 0, hitAt: 0.1, endsAt: 0.7, resolved: true, aim: { right: 0, forward: 0 }, reachFor: { x: 0, y: 0.4, z: 2 }, grade: "good" } as const;
    w.players.A.stroke = { ...stroke, aim: { ...stroke.aim }, reachFor: { ...stroke.reachFor }, dive: { vx: 0, vz: -9, far: 1.2 }, lift: 0 };
    hud.onEvent({ ...hit, shot: "lift", grade: "good" }, w);
    expect(callout.textContent).toBe("Cứu cầu!");
    // A dive that came off the frame is still called by its timing, and a stroke played standing by its grade.
    hud.onEvent({ ...hit, shot: "lift", grade: "late" }, w);
    expect(callout.textContent).toBe("Trễ");
    w.players.A.stroke = { ...stroke, aim: { ...stroke.aim }, reachFor: { ...stroke.reachFor }, dive: null, lift: 0 };
    hud.onEvent({ ...hit, shot: "lift", grade: "good" }, w);
    expect(callout.textContent).toBe("Tốt");
  });

  it("keeps the guide over the court short, and tells about the dive where there is room: under 'Điều khiển'", () => {
    const { hud, root } = setup();
    hud.showGuide();
    const over = [...root.querySelectorAll(".sn-guide-tip")].map((p) => p.textContent);
    expect(over).toHaveLength(2);
    const menu = [...guideTable(document, "touch").querySelectorAll(".sn-guide-tip")].map((p) => p.textContent);
    expect(menu).toHaveLength(3);
    expect(menu[2]).toContain("lao người");
  });

  it("says nothing about the opponent's shots", () => {
    const { hud, w, callout } = setup();
    hud.onEvent({ ...hit, side: "B" }, w);
    expect(callout.textContent).toBe("");
  });
});
