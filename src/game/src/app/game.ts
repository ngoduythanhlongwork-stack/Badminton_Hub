import { createSfx } from "../audio/sfx";
import { createInput, type InputMode } from "../input";
import type { Renderer, View } from "../render/greybox";
import { createAi, type AiController } from "../sim/ai";
import type { Side } from "../sim/court";
import { NO_INPUT } from "../sim/player";
import { FORMATS } from "../sim/rules";
import { createWorld, stepWorld, type World, type WorldEvent } from "../sim/world";
import { createHud } from "../ui/hud";
import { showScreen, type ScreenContext, type ScreenName, type Settings } from "../ui/screens";
import { CHARACTERS, type CharacterId } from "../ui/strings";
import { createStepper } from "./loop";

export type Screen = "title" | "setup" | "match" | "paused" | "result" | "unsupported";
export type { Settings };

export interface GameOptions {
  seed?: number;
  /** An AI plays the human's side too. For tests and for recording. */
  auto?: boolean;
  /** Simulated seconds per real second. For tests and for recording. */
  speed?: number;
  /** `null` runs without drawing; omitted, the game is told to create one through `makeRenderer`. */
  makeRenderer?: ((mount: HTMLElement) => Renderer) | null;
  /** Drive frames with requestAnimationFrame. Off in unit tests, which call `advance` themselves. */
  raf?: boolean;
}

const HUMAN: Side = "A";
const GUIDE_KEY = "sannha.guideSeen";
/** Metres above the floor where the timing call-out sits: just over the player's head. */
const HEAD_ROOM = 2.15;
// A first-time visitor should get rallies going; "Vừa" rarely makes a mistake.
const DEFAULTS: Settings = { character: "ti-lua", difficulty: "easy", format: "quick" };

const store = {
  get(view: Window | null, key: string): string | null {
    try {
      return view?.localStorage.getItem(key) ?? null;
    } catch {
      return null;
    }
  },
  set(view: Window | null, key: string, value: string): void {
    try {
      view?.localStorage.setItem(key, value);
    } catch {
      // Private mode: the guide will simply show again next time.
    }
  },
};

export function createGame(root: HTMLElement, opts: GameOptions = {}) {
  const doc = root.ownerDocument;
  const view = doc.defaultView;
  // A test and recording aid. Bounded, because the loop runs this many times the usual steps per frame.
  const speed = Math.min(16, Math.max(1, Number.isFinite(opts.speed) ? (opts.speed as number) : 1));

  root.classList.add("sn-root");
  const stage = doc.createElement("div");
  stage.className = "sn-stage";
  const hudRoot = doc.createElement("div");
  hudRoot.className = "sn-hud";
  const touchRoot = doc.createElement("div");
  touchRoot.className = "sn-touch";
  const overlay = doc.createElement("div");
  overlay.className = "sn-overlay";
  root.append(stage, hudRoot, touchRoot, overlay);

  let screen: Screen = "title";
  let settings: Settings = { ...DEFAULTS };
  let world: World | null = null;
  let ai: AiController | null = null;
  let autoAi: AiController | null = null;
  let names: Record<Side, string> = { A: "", B: "" };
  let viewOpts: View = { human: HUMAN, colors: { A: "#ffffff", B: "#ffffff" } };
  let guideOpen = false;
  let matches = 0;
  const log: WorldEvent[] = [];

  const sfx = createSfx(view);
  const hud = createHud(hudRoot, HUMAN);
  const input = createInput(touchRoot, (mode) => applyMode(mode), () => screen === "match");

  let renderer: Renderer | null = null;
  if (opts.makeRenderer) {
    try {
      renderer = opts.makeRenderer(stage);
    } catch {
      screen = "unsupported";
    }
  }

  function applyMode(mode: InputMode): void {
    root.dataset.input = mode;
    hud.setMode(mode);
  }

  const ctx: ScreenContext = {
    get settings() {
      return settings;
    },
    get mode() {
      return input.mode();
    },
    get muted() {
      return sfx.isMuted();
    },
    result: null,
    on: {
      quickPlay: () => go("setup"),
      enter: (s) => start(s),
      back: () => go("title"),
      resume: () => go("match"),
      toggleSound: () => sfx.setMuted(!sfx.isMuted()),
      quit: () => go("title"),
      rematch: () => start(),
      change: () => go("setup"),
    },
  };

  function go(next: Screen): void {
    screen = next;
    root.dataset.screen = next;
    const menu: ScreenName | null = next === "match" ? null : next;
    showScreen(overlay, menu, ctx);
    if (next === "match") input.sample();
    if (next === "title" || next === "setup") world = null;
  }

  function start(partial: Partial<Settings> = {}): void {
    settings = { ...settings, ...partial };
    const foe: CharacterId = settings.character === "ti-lua" ? "anh-hai" : "ti-lua";
    names = { A: CHARACTERS[settings.character].name, B: CHARACTERS[foe].name };
    viewOpts = {
      human: HUMAN,
      colors: { A: CHARACTERS[settings.character].color, B: CHARACTERS[foe].color },
      reducedMotion: view?.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false,
    };
    const seed = (opts.seed ?? Math.floor(Math.random() * 1e9)) + matches * 7919;
    matches += 1;
    world = createWorld({ format: FORMATS[settings.format], seed, firstServer: HUMAN });
    ai = createAi("B", settings.difficulty, seed + 1);
    autoAi = opts.auto ? createAi("A", "normal", seed + 2) : null;
    log.length = 0;
    ctx.result = null;
    hud.reset();
    hud.setNames(names);
    hud.update(world);
    guideOpen = !opts.auto && store.get(view, GUIDE_KEY) !== "1";
    if (guideOpen) hud.showGuide();
    else hud.hideGuide();
    go("match");
  }

  function onEvent(e: WorldEvent, w: World): void {
    log.push(e);
    if (log.length > 400) log.shift();
    hud.onEvent(e, w);
    if (e.type === "swing") sfx.swish();
    if (e.type === "hit") {
      sfx.hit(e.speed);
      if (guideOpen && e.side === HUMAN) {
        // The first serve is struck: the player has found the buttons.
        guideOpen = false;
        hud.hideGuide();
        store.set(view, GUIDE_KEY, "1");
      }
    }
    if (e.type === "net") sfx.net();
    if (e.type === "landed") sfx.land();
    if (e.type === "point") sfx.whistle();
  }

  const stepper = createStepper(
    () => {
      const w = world;
      if (!w || screen !== "match") return;
      const mine = autoAi ? autoAi.update(w) : input.sample();
      for (const e of stepWorld(w, { A: mine, B: ai ? ai.update(w) : NO_INPUT })) onEvent(e, w);
      if (w.phase === "over") {
        ctx.result = { score: w.score, human: HUMAN, names };
        go("result");
      }
    },
    { maxSteps: 8 * speed },
  );

  function advance(seconds: number): void {
    if (input.pausePressed()) {
      if (screen === "match") go("paused");
      else if (screen === "paused") go("match");
    }
    if (screen === "match") stepper.advance(seconds * speed);
    if (world) {
      hud.update(world);
      renderer?.render(world, stepper.alpha(), viewOpts);
      const me = world.players[HUMAN].pos;
      hud.anchorCallout(renderer ? renderer.screenPoint({ x: me.x, y: HEAD_ROOM, z: me.z }) : null);
    }
  }

  const onHidden = () => {
    if (doc.hidden && screen === "match") go("paused");
  };
  // Another window took the keyboard: the keys have been let go, so the rally must not carry on without the player.
  const onBlur = () => {
    if (screen === "match" && !opts.auto) go("paused");
  };
  view?.addEventListener("blur", onBlur);
  const onResize = () => renderer?.resize();
  doc.addEventListener("visibilitychange", onHidden);
  view?.addEventListener("resize", onResize);
  view?.addEventListener("orientationchange", onResize);

  let frame = 0;
  let last = 0;
  const tick = (now: number) => {
    const elapsed = last ? Math.min(0.25, (now - last) / 1000) : 0;
    last = now;
    advance(elapsed);
    frame = view!.requestAnimationFrame(tick);
  };
  if (opts.raf !== false && view) frame = view.requestAnimationFrame(tick);

  applyMode(input.mode());
  go(screen);

  return {
    screen: (): Screen => screen,
    world: (): World | null => world,
    /** Where a point of the court is on screen, in CSS pixels; null when nothing is being drawn. For the browser checks. */
    project: (p: { x: number; y: number; z: number }) => (renderer ? renderer.screenPoint(p) : null),
    settings: (): Settings => settings,
    /** The most recent match events, newest last. For tests and debugging. */
    events: (): readonly WorldEvent[] => log,
    start,
    advance,
    dispose() {
      if (frame && view) view.cancelAnimationFrame(frame);
      doc.removeEventListener("visibilitychange", onHidden);
      view?.removeEventListener("blur", onBlur);
      view?.removeEventListener("resize", onResize);
      view?.removeEventListener("orientationchange", onResize);
      input.dispose();
      hud.dispose();
      sfx.dispose();
      renderer?.dispose();
      root.replaceChildren();
      root.classList.remove("sn-root");
    },
  };
}
