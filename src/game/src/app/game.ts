import { createSfx } from "../audio/sfx";
import { createInput, type InputMode } from "../input";
import type { Renderer, View } from "../render";
import type { CameraPose } from "../render/camera";
import { DT } from "../sim/shuttle";
import { createAi, type AiController } from "../sim/ai";
import type { Side } from "../sim/court";
import { NO_INPUT } from "../sim/player";
import { reactionTo } from "../sim/reaction";
import { FORMATS } from "../sim/rules";
import { createWorld, stepWorld, type World, type WorldEvent } from "../sim/world";
import { createHud } from "../ui/hud";
import { showScreen, type ScreenContext, type ScreenName, type Settings } from "../ui/screens";
import { CHARACTERS, FOE, type CharacterId } from "../ui/strings";
import type { Venue } from "../venue";
import { createAssist } from "./assist";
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
/** How far to either side the camera behind the menus drifts, in radians about the middle of the court. */
const MENU_SWING = 0.45;
/** How long the match stands still on a perfect smash. */
const HIT_STOP = 0.05;
// A first-time visitor should get rallies going; "Vừa" rarely makes a mistake.
const DEFAULTS: Settings = { character: "ti-lua", venue: "yard", difficulty: "easy", format: "quick" };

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
  let viewOpts: View = { human: HUMAN, characters: { A: "ti-lua", B: "anh-hai" } };
  let guideOpen = false;
  /** Seconds of match time still to be withheld after a perfect smash. */
  let hold = 0;
  const brake: Record<Side, { peak: number; at: number }> = { A: { peak: 0, at: -1 }, B: { peak: 0, at: -1 } };
  /** A camera asked for through the debug handle; it stays until `null` is asked for. */
  let shotCamera: CameraPose | null = null;
  /** Seconds since the page opened, for anything that moves whether or not a match is on. */
  let clock = 0;
  /** Who stands at the near end of the match that plays behind the menus, and where that match is played. */
  let preview: { character: CharacterId; venue: Venue } = { character: settings.character, venue: settings.venue };
  /** Behind the menus two computer players keep a match going, so the first thing a visitor sees is the game. */
  let backdrop: { world: World; a: AiController; b: AiController } | null = null;
  const still = (): boolean => view?.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  /** Wider than tall. A square screen is laid out as a tall one, here and in the style sheet. */
  const isWide = (): boolean => (renderer?.aspect() ?? 1) > 1;
  let matches = 0;
  const log: WorldEvent[] = [];

  const sfx = createSfx(view);
  const assist = createAssist(HUMAN);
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

  renderer?.setFootstep((side) => {
    if (screen === "match") sfx.step(side === HUMAN ? 1 : 0.5);
  });
  const onMenuClick = (e: Event) => {
    if ((e.target as HTMLElement | null)?.closest?.("button, label, summary, a")) sfx.click();
  };
  overlay.addEventListener("click", onMenuClick);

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
      preview: (picked) => {
        preview = { character: picked.character, venue: picked.venue };
        // The hall is heard as soon as it is seen.
        sfx.setVenue(picked.venue);
      },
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
    sfx.setScene(next === "match" ? "match" : "menu");
    // Also on the way back from a setup screen where the other court was only looked at.
    sfx.setVenue(settings.venue);
    // A press held from before a pause must not be played on the way back in.
    assist.reset();
    if (next === "match") input.sample();
    if (next === "title" || next === "setup") {
      world = null;
      preview = { character: settings.character, venue: settings.venue };
    }
  }

  function start(partial: Partial<Settings> = {}): void {
    settings = { ...settings, ...partial };
    const foe = FOE[settings.character];
    names = { A: CHARACTERS[settings.character].name, B: CHARACTERS[foe].name };
    viewOpts = {
      human: HUMAN,
      characters: { A: settings.character, B: foe },
      venue: settings.venue,
      reducedMotion: still(),
    };
    const seed = (opts.seed ?? Math.floor(Math.random() * 1e9)) + matches * 7919;
    matches += 1;
    world = createWorld({ format: FORMATS[settings.format], seed, firstServer: HUMAN });
    ai = createAi("B", settings.difficulty, seed + 1);
    autoAi = opts.auto ? createAi("A", "normal", seed + 2) : null;
    log.length = 0;
    // The match clock starts again from nought, so a squeak late in the last match must not hold these back.
    for (const side of ["A", "B"] as const) brake[side] = { peak: 0, at: -1 };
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
    renderer?.onEvent(e, w);
    if (e.type === "swing") sfx.swish();
    if (e.type === "hit") {
      sfx.hit(e.shot, e.grade, e.speed);
      // A perfect smash lands with a beat of stillness. Not when the clock is being driven for a test or a recording.
      if (e.shot === "smash" && e.grade === "perfect" && speed === 1 && !viewOpts.reducedMotion) hold = HIT_STOP;
      if (guideOpen && e.side === HUMAN) {
        // The first serve is struck: the player has found the buttons.
        guideOpen = false;
        hud.hideGuide();
        store.set(view, GUIDE_KEY, "1");
      }
    }
    if (e.type === "net") sfx.net();
    if (e.type === "landed") sfx.land();
    if (e.type === "point") {
      // A whistle is how a point is called in the yard. In the hall the umpire calls it with an arm.
      if (settings.venue === "yard") sfx.whistle();
      sfx.crowd(reactionTo(w, e));
    }
  }

  const stepper = createStepper(
    () => {
      const w = world;
      if (!w || screen !== "match") return;
      const mine = autoAi ? autoAi.update(w) : assist.apply(w, input.sample());
      for (const e of stepWorld(w, { A: mine, B: ai ? ai.update(w) : NO_INPUT })) onEvent(e, w);
      // Shoes squeak when a run is stopped short.
      for (const side of ["A", "B"] as const) {
        const v = Math.hypot(w.players[side].vel.x, w.players[side].vel.z);
        const b = brake[side];
        b.peak = Math.max(v, b.peak - 14 * DT);
        if (b.peak - v > 2.4 && w.time - b.at > 0.5) {
          b.at = w.time;
          b.peak = v;
          sfx.squeak();
        }
      }
      if (w.phase === "over") {
        ctx.result = { score: w.score, human: HUMAN, names };
        go("result");
      }
    },
    { maxSteps: 8 * speed },
  );

  const backdropStepper = createStepper(() => {
    const b = backdrop;
    if (!b) return;
    for (const e of stepWorld(b.world, { A: b.a.update(b.world), B: b.b.update(b.world) })) renderer?.onEvent(e, b.world);
  });

  /** The view behind the title and setup menus: from the street end, drifting slowly from side to side. */
  function menuCamera(): CameraPose {
    // No further round than this: beyond it the camera is inside the crown of a flame tree, and half the screen is leaves.
    const a = still() ? MENU_SWING : Math.sin(clock * 0.07) * MENU_SWING;
    const wide = isWide();
    const r = wide ? 13.5 : 19;
    return { position: { x: Math.sin(a) * r, y: wide ? 4.6 : 8, z: Math.cos(a) * r }, target: { x: 0, y: 1.2, z: -1 }, fovDeg: wide ? 42 : 52 };
  }

  /** The view behind the result: close on whoever won, set to the side the score panel leaves free. */
  function winnerCamera(w: World): CameraPose | null {
    const winner = w.score.winner;
    if (!winner) return null;
    const p = w.players[winner].pos;
    const toNet = p.z > 0 ? -1 : 1;
    const wide = isWide();
    // From in front of the player, on their own side of the net, and from the middle of the court outwards.
    const reach = wide ? 4.2 : 5.2;
    const ahead = Math.min(reach * 0.86, Math.max(0.3, Math.abs(p.z) - 0.7));
    const across = Math.sqrt(reach * reach - ahead * ahead) * (p.x > 0 ? -1 : 1);
    // On a wide screen the panel is on the left, so the camera aims left of the player; on a tall one the panel is
    // at the bottom, so it aims below.
    const aside = wide ? 1.25 : 0;
    const right = { x: (toNet * ahead) / reach, z: -across / reach };
    // Never from across the net: its tape would cut the player in two.
    const z = p.z + toNet * ahead - right.z * aside;
    return {
      position: { x: p.x + across - right.x * aside, y: wide ? 1.5 : 1.9, z: -toNet * Math.max(0.45, -toNet * z) },
      target: { x: p.x - right.x * aside, y: wide ? 1.05 : 0.15, z: p.z - right.z * aside },
      fovDeg: 40,
    };
  }

  function advance(seconds: number): void {
    clock += seconds;
    const held = Math.min(hold, seconds);
    hold -= held;
    seconds -= held;
    if (input.pausePressed()) {
      if (screen === "match") go("paused");
      else if (screen === "paused") go("match");
    }
    if (screen === "match") stepper.advance(seconds * speed);
    if (renderer && !world && (screen === "title" || screen === "setup")) {
      if (!backdrop || backdrop.world.phase === "over") {
        const seed = (opts.seed ?? Math.floor(Math.random() * 1e9)) + 4099;
        backdrop = { world: createWorld({ format: FORMATS.quick, seed, firstServer: "A" }), a: createAi("A", "normal", seed + 1), b: createAi("B", "normal", seed + 2) };
      }
      // A visitor who asked for less motion gets the yard with the players standing ready, not an endless match
      // that no button stops.
      if (!still()) backdropStepper.advance(seconds);
      renderer.setCamera(menuCamera());
      renderer.render(backdrop.world, 0, { human: HUMAN, characters: { A: preview.character, B: FOE[preview.character] }, venue: preview.venue, reducedMotion: still() });
    }
    if (world) {
      hud.update(world);
      renderer?.setCamera(screen === "result" ? winnerCamera(world) : shotCamera);
      renderer?.render(world, stepper.alpha(), viewOpts);
      const me = world.players[HUMAN].pos;
      hud.anchorCallout(renderer ? renderer.screenPoint({ x: me.x, y: HEAD_ROOM, z: me.z }) : null);
    }
  }

  const onHidden = () => {
    if (doc.hidden && screen === "match") go("paused");
    // The music must not play on from a tab nobody is looking at.
    sfx.setAway(doc.hidden);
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
    /** Moves the camera for a close look; `null` puts it back behind the player. For the screenshot run. */
    camera: (pose: CameraPose | null) => {
      shotCamera = pose;
    },
    /** Draw calls and triangles of the last frame; null when nothing is being drawn. For measuring. */
    stats: () => renderer?.stats() ?? null,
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
