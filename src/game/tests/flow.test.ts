// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createGame } from "../src/app/game";
import type { Renderer, View } from "../src/render";
import type { CameraPose } from "../src/render/camera";
import { LOOKS } from "../src/render/character/looks";
import { CROWN_RADIUS, TREES } from "../src/render/scene";
import { CHARACTERS, FOE, type CharacterId } from "../src/ui/strings";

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

/** Stands in for the 3D picture: draws nothing, and remembers the match time and the camera of every frame. */
function fakeRenderer(aspect = 16 / 9) {
  const frames: { time: number; camera: CameraPose | null; view: View }[] = [];
  let camera: CameraPose | null = null;
  const renderer: Renderer = {
    canvas: document.createElement("canvas"),
    render: (w, _alpha, view) => void frames.push({ time: w.time, camera, view }),
    onEvent: () => undefined,
    screenPoint: () => ({ x: 0, y: 0 }),
    setCamera: (pose) => {
      camera = pose;
    },
    setFootstep: () => undefined,
    stats: () => ({ calls: 0, triangles: 0, geometries: 0, textures: 0, pixelRatio: 1, shadows: true, post: true }),
    aspect: () => aspect,
    resize: () => undefined,
    dispose: () => undefined,
  };
  return { renderer, frames };
}
const key = (el: Element, shiftKey = false) => el.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", shiftKey, bubbles: true, cancelable: true }));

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
    expect(game.settings()).toEqual({ character: "ti-lua", venue: "yard", difficulty: "easy", format: "quick" });
  });

  it("uses what was picked on the setup screen", () => {
    make();
    click("Đánh nhanh");
    (root.querySelector('input[name="character"][value="anh-hai"]') as HTMLInputElement).click();
    (root.querySelector('input[name="difficulty"][value="normal"]') as HTMLInputElement).click();
    (root.querySelector('input[name="format"][value="full"]') as HTMLInputElement).click();
    click("Vào trận");
    expect(game.settings()).toEqual({ character: "anh-hai", venue: "yard", difficulty: "normal", format: "full" });
    expect(game.world()?.score.format.id).toBe("full");
    const names = [...root.querySelectorAll(".sn-board-name")].map((n) => n.textContent);
    expect(names).toEqual(["Anh Hai", "Tí Lửa"]);
  });

  it("plays in the hall when the hall is picked, and shows it behind the menu before the match is entered", () => {
    const { renderer, frames } = fakeRenderer();
    make({ makeRenderer: () => renderer });
    click("Đánh nhanh");
    game.advance(1 / 60);
    expect(frames.at(-1)!.view.venue).toBe("yard");
    (root.querySelector('input[name="venue"][value="arena"]') as HTMLInputElement).click();
    game.advance(1 / 60);
    // Still on the setup screen: the visitor sees what they are choosing.
    expect(game.screen()).toBe("setup");
    expect(frames.at(-1)!.view.venue).toBe("arena");
    click("Vào trận");
    game.advance(1 / 60);
    expect(game.settings().venue).toBe("arena");
    expect(frames.at(-1)!.view.venue).toBe("arena");
  });

  it("forgets a court that was only looked at", () => {
    const { renderer, frames } = fakeRenderer();
    make({ makeRenderer: () => renderer });
    click("Đánh nhanh");
    (root.querySelector('input[name="venue"][value="arena"]') as HTMLInputElement).click();
    click("Quay lại");
    game.advance(1 / 60);
    expect(game.settings().venue).toBe("yard");
    expect(frames.at(-1)!.view.venue).toBe("yard");
  });

  it("puts the two tournament players across the net from each other, on either court", () => {
    make();
    click("Đánh nhanh");
    (root.querySelector('input[name="character"][value="lam-dan"]') as HTMLInputElement).click();
    click("Vào trận");
    expect(game.settings().venue).toBe("yard");
    expect([...root.querySelectorAll(".sn-board-name")].map((n) => n.textContent)).toEqual(["Lâm Đan", "Lý Tông Vỹ"]);
    // The same pairing the other way round.
    game.start({ character: "ly-tong-vy", venue: "arena" });
    expect([...root.querySelectorAll(".sn-board-name")].map((n) => n.textContent)).toEqual(["Lý Tông Vỹ", "Lâm Đan"]);
  });

  it("puts the two women across the net from each other", () => {
    make();
    click("Đánh nhanh");
    (root.querySelector('input[name="character"][value="ut-mai"]') as HTMLInputElement).click();
    click("Vào trận");
    expect([...root.querySelectorAll(".sn-board-name")].map((n) => n.textContent)).toEqual(["Út Mai", "Chị Sen"]);
    game.start({ character: "chi-sen" });
    expect([...root.querySelectorAll(".sn-board-name")].map((n) => n.textContent)).toEqual(["Chị Sen", "Út Mai"]);
  });

  it("gives every character a look, and an opponent who is paired back with them", () => {
    const ids = Object.keys(CHARACTERS) as CharacterId[];
    expect(Object.keys(LOOKS).sort()).toEqual([...ids].sort());
    for (const id of ids) {
      expect(FOE[id]).not.toBe(id);
      expect(FOE[FOE[id]]).toBe(id);
    }
    // No two wear the same shirt, and no two share a name.
    expect(new Set(ids.map((id) => LOOKS[id].shirt)).size).toBe(ids.length);
    expect(new Set(ids.map((id) => CHARACTERS[id].name)).size).toBe(ids.length);
  });

  it("offers six characters and two courts, each with a line about it", () => {
    make();
    click("Đánh nhanh");
    for (const [name, count] of [["character", 6], ["venue", 2]] as const) {
      const options = [...root.querySelectorAll(`input[name="${name}"]`)];
      expect(options).toHaveLength(count);
      for (const o of options) expect(o.parentElement!.querySelector("small")!.textContent!.length).toBeGreaterThan(10);
    }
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
    document.body.dispatchEvent(new PointerEvent("pointerdown", { pointerId: 1, pointerType: "touch", bubbles: true }));
    game.advance(1 / 60);
    expect(root.dataset.input).toBe("touch");
    expect(root.querySelector(".sn-prompt")!.textContent).toContain("Chạm Phông");
  });

  it("leaves the arrow keys to the setup screen and takes them in a match", () => {
    make();
    click("Đánh nhanh");
    const press = () => window.dispatchEvent(new KeyboardEvent("keydown", { code: "ArrowRight", bubbles: true, cancelable: true }));
    expect(press()).toBe(true);
    window.dispatchEvent(new KeyboardEvent("keyup", { code: "ArrowRight", bubbles: true }));
    click("Vào trận");
    expect(press()).toBe(false);
  });

  it("starts a new match with a clean board: no call-out left over from the one that was quit", () => {
    // The call-out is timed on the match clock, and a new match starts that clock again from zero.
    make();
    game.start();
    const callout = root.querySelector(".sn-callout")!;
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyI", bubbles: true }));
    for (let i = 0; i < 240; i += 1) game.advance(1 / 60);
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyL", bubbles: true }));
    for (let i = 0; i < 40 && callout.textContent === ""; i += 1) game.advance(1 / 60);
    expect(callout.textContent).not.toBe("");
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape", bubbles: true }));
    game.advance(1 / 60);
    click("Về màn hình chính");
    game.start();
    game.advance(1 / 60);
    expect(callout.textContent).toBe("");
  });

  it("keeps the final score of a game on the board until the next game starts", () => {
    // The rules zero the points the instant a game is won; a board that jumped to 0–0 would hide how it ended.
    make({ auto: true });
    game.start({ format: "full" });
    const points = () => [...root.querySelectorAll(".sn-board-points")].map((n) => Number(n.textContent));
    let seen = false;
    for (let t = 0; t < 1500 && game.screen() === "match" && !seen; t += 1 / 60) {
      game.advance(1 / 60);
      const w = game.world()!;
      if (w.phase === "point" && w.score.history.length === 1 && w.score.points.A === 0 && w.score.points.B === 0) {
        seen = true;
        const last = w.score.history[0]!;
        expect(points().sort()).toEqual([last.A, last.B].sort());
        expect(root.querySelector(".sn-board-game")!.textContent).toBe("Game 1");
        expect(root.querySelector(".sn-banner")!.textContent).toMatch(/thắng game 1 · \d+–\d+/);
      }
    }
    expect(seen).toBe(true);
    for (let i = 0; i < 200 && game.world()!.phase === "point"; i += 1) game.advance(1 / 60);
    expect(points()).toEqual([0, 0]);
    expect(root.querySelector(".sn-board-game")!.textContent).toBe("Game 2");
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

  it("offers a way out from the title screen, back to the site's home page, under the button that starts a game", () => {
    make();
    const exit = [...root.querySelectorAll("a")].find((a) => a.textContent === "Thoát");
    expect(exit?.getAttribute("href")).toBe("/");
    // "Thoát" alone does not say where to; a screen reader is told.
    expect(exit?.getAttribute("aria-label")).toContain("trang chủ");
    const play = [...root.querySelectorAll("button")].find((b) => b.textContent === "Đánh nhanh")!;
    expect(play.compareDocumentPosition(exit!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Starting a game stays the thing Enter does.
    expect(document.activeElement).toBe(play);
  });

  it.each([
    ["wide", 16 / 9],
    ["tall", 9 / 16],
  ])("keeps the camera behind the menus out of the trees on a %s screen", (_name, aspect) => {
    const { renderer, frames } = fakeRenderer(aspect);
    make({ makeRenderer: () => renderer });
    // Long enough for the slow drift to reach both ends of its swing.
    for (let t = 0; t < 100; t += 0.25) game.advance(0.25);
    expect(frames.length).toBeGreaterThan(100);
    for (const f of frames) {
      const at = f.camera!.position;
      for (const tree of TREES) {
        // A crown the camera is inside of, or right up against, fills the screen with leaves.
        expect(Math.hypot(at.x - tree.x, at.z - tree.z)).toBeGreaterThan(CROWN_RADIUS * tree.size + 2);
      }
    }
  });

  it("plays a match behind the title, so the first thing a visitor sees is the game", () => {
    const { renderer, frames } = fakeRenderer();
    make({ makeRenderer: () => renderer });
    for (let i = 0; i < 120; i += 1) game.advance(1 / 60);
    expect(game.screen()).toBe("title");
    expect(frames.at(-1)!.time).toBeGreaterThan(1.5);
    // It is a backdrop, not the visitor's match.
    expect(game.world()).toBeNull();
  });

  it("holds the backdrop still for a visitor who asked for less motion", () => {
    // Nothing on the title screen stops that match, so for this visitor it must never start (WCAG 2.2.2).
    const before = window.matchMedia;
    window.matchMedia = ((query: string) => ({ matches: query.includes("prefers-reduced-motion") })) as unknown as typeof window.matchMedia;
    try {
      const { renderer, frames } = fakeRenderer();
      make({ makeRenderer: () => renderer });
      for (let i = 0; i < 120; i += 1) game.advance(1 / 60);
      expect(frames.length).toBeGreaterThan(100);
      expect(frames.at(-1)!.time).toBe(0);
      expect(frames.at(-1)!.camera).toEqual(frames[0]!.camera);
    } finally {
      window.matchMedia = before;
    }
  });

  it.each([16 / 9, 9 / 16])("shows the winner from their own side of the net (screen %f wide)", (aspect) => {
    // From across the net the tape would cut the winner in two.
    const { renderer, frames } = fakeRenderer(aspect);
    make({ makeRenderer: () => renderer, auto: true, speed: 16 });
    game.start({ difficulty: "easy", format: "quick" });
    playOut();
    expect(game.screen()).toBe("result");
    game.advance(1 / 60);
    const w = game.world()!;
    const at = w.players[w.score.winner!].pos;
    const camera = frames.at(-1)!.camera!;
    expect(camera.position.z * Math.sign(at.z)).toBeGreaterThanOrEqual(0.45);
    // And it is the winner it looks at, give or take the room left for the score panel.
    expect(Math.hypot(camera.target.x - at.x, camera.target.z - at.z)).toBeLessThan(1.5);
  });

  it("keeps Tab inside the setup menu, stopping only where Tab really stops", () => {
    // Of each group of radio buttons the browser gives Tab only the chosen one. A trap that counted them all would
    // send the focus to one that cannot take it, or let it out to the match behind.
    make();
    click("Đánh nhanh");
    const radios = [...root.querySelectorAll<HTMLInputElement>('input[name="character"]')];
    radios[1]!.click();
    const stops = [...root.querySelectorAll<HTMLElement>(".sn-panel button, .sn-panel input")].filter((el) => !(el instanceof HTMLInputElement) || el.checked);
    const first = stops[0]!;
    const last = stops.at(-1)!;
    expect(first).toBe(radios[1]);

    last.focus();
    key(last);
    expect(document.activeElement).toBe(first);
    key(first, true);
    expect(document.activeElement).toBe(last);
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
