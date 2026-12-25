// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createGame } from "../src/app/game";

let root: HTMLElement;
let game: ReturnType<typeof createGame>;

const click = (text: string) => {
  const b = [...root.querySelectorAll("button")].find((x) => x.textContent === text);
  if (!b) throw new Error(`no button "${text}"`);
  b.click();
};
const make = (opts: Parameters<typeof createGame>[1] = {}) => {
  game = createGame(root, { makeRenderer: null, raf: false, seed: 11, ...opts });
  return game;
};
/** Plays until the result screen, in frames no longer than a real one. */
const playOut = (limitSeconds = 1200) => {
  for (let t = 0; t < limitSeconds && game.screen() === "match"; t += 1 / 60) game.advance(1 / 60);
};

beforeEach(() => {
  localStorage.clear();
  root = document.createElement("div");
  document.body.append(root);
});
afterEach(() => {
  game?.dispose();
  root.remove();
});

describe("game flow", () => {
  it("gets from the title into a match in two presses", () => {
    make();
    expect(game.screen()).toBe("title");
    click("Đánh nhanh");
    expect(game.screen()).toBe("setup");
    click("Vào trận");
    expect(game.screen()).toBe("match");
    expect(game.world()?.phase).toBe("serve");
    expect(game.settings()).toEqual({ character: "ti-lua", difficulty: "easy", format: "quick" });
  });

  it("uses what was picked on the setup screen", () => {
    make();
    click("Đánh nhanh");
    (root.querySelector('input[name="character"][value="anh-hai"]') as HTMLInputElement).click();
    (root.querySelector('input[name="difficulty"][value="normal"]') as HTMLInputElement).click();
    (root.querySelector('input[name="format"][value="full"]') as HTMLInputElement).click();
    click("Vào trận");
    expect(game.settings()).toEqual({ character: "anh-hai", difficulty: "normal", format: "full" });
    expect(game.world()?.score.format.id).toBe("full");
    const names = [...root.querySelectorAll(".sn-board-name")].map((n) => n.textContent);
    expect(names).toEqual(["Anh Hai", "Tí Lửa"]);
  });

  it("plays a whole match to the result screen and names the winner", () => {
    make({ auto: true, speed: 20 });
    game.start();
    playOut();
    expect(game.screen()).toBe("result");
    const w = game.world()!;
    expect(w.score.winner).not.toBeNull();
    const heading = root.querySelector(".sn-result")!.textContent;
    expect(heading).toBe(w.score.winner === "A" ? "Bạn thắng!" : "Bạn thua");
    const cells = [...root.querySelectorAll(".sn-score td")].map((c) => Number(c.textContent));
    expect(cells).toEqual([w.score.history[0]!.A, w.score.history[0]!.B]);
    expect(root.querySelector(".sn-link")?.getAttribute("href")).toBe("/matches");
  });

  it("starts again from 0–0 on Đánh lại", () => {
    make({ auto: true, speed: 20 });
    game.start();
    playOut();
    click("Đánh lại");
    expect(game.screen()).toBe("match");
    expect(game.world()!.score.points).toEqual({ A: 0, B: 0 });
    expect(game.world()!.phase).toBe("serve");
  });

  it("does not run the match while paused, and resumes where it stopped", () => {
    make({ auto: true });
    game.start();
    game.advance(1 / 60);
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape" }));
    game.advance(1 / 60);
    expect(game.screen()).toBe("paused");
    const t = game.world()!.time;
    game.advance(1);
    expect(game.world()!.time).toBe(t);
    click("Tiếp tục");
    game.advance(1 / 60);
    expect(game.world()!.time).toBeGreaterThan(t);
  });

  it("pauses by itself when the tab is hidden", () => {
    make({ auto: true });
    game.start();
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    document.dispatchEvent(new Event("visibilitychange"));
    expect(game.screen()).toBe("paused");
    Object.defineProperty(document, "hidden", { configurable: true, get: () => false });
  });

  it("does not jump ahead after a frozen frame", () => {
    make({ auto: true });
    game.start();
    game.advance(30);
    expect(game.world()!.time).toBeLessThan(0.1);
  });

  it("shows the controls on the first match only, until the first serve is struck", () => {
    make();
    game.start();
    const guide = root.querySelector(".sn-guide-wrap") as HTMLElement;
    expect(guide.hidden).toBe(false);
    expect(guide.textContent).toContain("Phông cầu");
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyI" }));
    for (let i = 0; i < 60; i += 1) game.advance(1 / 60);
    expect(game.events().some((e) => e.type === "hit" && e.side === "A")).toBe(true);
    expect(guide.hidden).toBe(true);
    game.start();
    expect(guide.hidden).toBe(true);
  });

  it("tells the player how to serve, in the words of the device in use", () => {
    make();
    game.start();
    game.advance(1 / 60);
    expect(root.querySelector(".sn-prompt")!.textContent).toContain("Bấm I");
    root.querySelector('[data-action="clear"]')!.dispatchEvent(new PointerEvent("pointerdown", { pointerId: 1, bubbles: true }));
    expect(root.dataset.input).toBe("touch");
  });

  it("goes back to the title from pause, dropping the match", () => {
    make({ auto: true });
    game.start();
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape" }));
    game.advance(1 / 60);
    click("Về màn hình chính");
    expect(game.screen()).toBe("title");
    expect(game.world()).toBeNull();
  });

  it("says so plainly when 3D graphics cannot start", () => {
    make({
      makeRenderer: () => {
        throw new Error("no webgl");
      },
    });
    expect(game.screen()).toBe("unsupported");
    expect(root.textContent).toContain("WebGL");
  });
});
