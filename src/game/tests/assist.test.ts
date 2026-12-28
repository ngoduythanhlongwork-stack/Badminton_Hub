import { describe, expect, it } from "vitest";
import { createAssist } from "../src/app/assist";
import { createAi } from "../src/sim/ai";
import { NO_INPUT, type Action, type Grade, type PlayerInput } from "../src/sim/player";
import { FORMATS } from "../src/sim/rules";
import { DT } from "../src/sim/shuttle";
import { createWorld, EARLY_PRESS, pressPlan, pressWouldConnect, stepWorld, swingWouldReach, type World, type WorldEvent } from "../src/sim/world";

/**
 * A person at the keys, as far as timing goes: the feet are a computer player's, the button is pressed once for
 * each shuttle that comes over, `delay` seconds after the "press now" ring lights. `assisted` puts the press through
 * the helper the game uses; without it the press goes to the match as it is.
 */
function play(opts: { delay: number; assisted: boolean; action?: Action; points?: number }) {
  // The same matches are asked for by more than one test, and they are the slow part: played once, then kept.
  const key = [opts.delay, opts.assisted, opts.action, opts.points].join("|");
  const kept = played.get(key);
  if (kept) return kept;
  // One match is a small sample: from one seed to the next the share of clean hits moves by several in a hundred.
  // So the figures are taken over several matches together.
  const matches = SEEDS.map((seed) => playOne({ ...opts, seed }));
  const grades = matches.flatMap((m) => m.grades);
  const share = (...wanted: Grade[]) => grades.filter((g) => wanted.includes(g)).length / Math.max(1, grades.length);
  const dives = matches.reduce((sum, m) => sum + m.dives, 0) / Math.max(1, grades.length);
  const result = { grades, clean: share("perfect", "good"), miss: share("miss"), perfect: share("perfect"), dives };
  played.set(key, result);
  return result;
}
const SEEDS = [1, 3, 5, 9, 12];
const played = new Map<string, { grades: Grade[]; clean: number; miss: number; perfect: number; dives: number }>();

function playOne(opts: { delay: number; assisted: boolean; seed: number; action?: Action; points?: number }): { grades: Grade[]; dives: number } {
  const seed = opts.seed;
  const w = createWorld({ format: FORMATS.full, seed, firstServer: "A" });
  const feet = createAi("A", "normal", seed + 1);
  const foe = createAi("B", "easy", seed + 2);
  const assist = createAssist("A");
  const grades: Array<Grade> = [];
  let litAt: number | null = null;
  let pressedFor = -1;
  let points = 0;
  let dives = 0;
  for (let i = 0; i < 400_000 && points < (opts.points ?? 30) && w.phase !== "over"; i += 1) {
    const moved = feet.update(w);
    let action: Action | null = null;
    if (w.phase === "serve") {
      // Serving is not what is being measured: the computer's own serve is let through.
      action = moved.action;
      litAt = null;
    } else if (w.phase === "rally" && w.lastHitter === "B" && w.flightStart !== pressedFor) {
      if (litAt === null && pressWouldConnect(w, "A")) litAt = w.time;
      if (litAt !== null && w.time >= litAt + opts.delay - 1e-9) {
        action = opts.action ?? "clear";
        pressedFor = w.flightStart;
        litAt = null;
      }
    } else {
      litAt = null;
    }
    const raw: PlayerInput = { right: moved.right, forward: moved.forward, action };
    const mine = opts.assisted ? assist.apply(w, raw) : raw;
    for (const e of stepWorld(w, { A: mine, B: foe.update(w) })) {
      if (e.type === "hit" && e.side === "A" && w.rallyHits > 1) {
        grades.push(e.grade);
        if (w.players.A.stroke?.dive) dives += 1;
      }
      if (e.type === "miss" && e.side === "A") grades.push("miss");
      if (e.type === "point") points += 1;
    }
  }
  return { grades, dives };
}

/** Runs a match of two computer players until `when` holds; the match is left at that step. */
function until(when: (w: World) => boolean, seed = 5): World {
  const w = createWorld({ format: FORMATS.full, seed, firstServer: "A" });
  const a = createAi("A", "normal", seed + 1);
  const b = createAi("B", "easy", seed + 2);
  for (let i = 0; i < 200_000 && !when(w); i += 1) {
    const mine = a.update(w);
    // Once the shuttle is on its way over, A's own button is left alone for the test to press.
    const coming = w.phase === "rally" && w.lastHitter === "B";
    stepWorld(w, { A: coming ? { ...mine, action: null } : mine, B: b.update(w) });
  }
  return w;
}
const run = (w: World, steps: number, first: PlayerInput, assist?: ReturnType<typeof createAssist>): WorldEvent[] => {
  const events: WorldEvent[] = [];
  for (let i = 0; i < steps; i += 1) {
    const raw = i === 0 ? first : NO_INPUT;
    events.push(...stepWorld(w, { A: assist ? assist.apply(w, raw) : raw, B: NO_INPUT }));
  }
  return events;
};
const press = (action: Action): PlayerInput => ({ right: 0, forward: 0, action });
const incoming = (w: World) => w.phase === "rally" && w.lastHitter === "B" && w.rallyHits >= 2;

describe("the ring that says press now", () => {
  it("lights before the racket could meet the shuttle, by about a person's reaction time", () => {
    const w = until((w) => incoming(w) && pressWouldConnect(w, "A"));
    // A press taken as it is would still swing through air: that is the head start the player is given.
    expect(swingWouldReach(w, "A", "clear")).toBe(false);
    const wait = pressPlan(w, "A", "clear");
    expect(wait).not.toBeNull();
    expect(wait!).toBeGreaterThan(0.05);
    expect(wait!).toBeLessThanOrEqual(EARLY_PRESS + 1e-9);
  });

  it("is not lit while the shuttle is still far off, nor for the player who has just hit", () => {
    const w = until(incoming);
    expect(pressWouldConnect(w, "A")).toBe(false);
    expect(pressWouldConnect(w, "B")).toBe(false);
    for (const action of ["clear", "drop", "smash", "drive"] as const) expect(pressPlan(w, "A", action)).toBeNull();
  });
});

describe("a press made a little early", () => {
  it("meets the shuttle cleanly with the help, and missed without it", () => {
    const lit = (w: World) => incoming(w) && pressWouldConnect(w, "A");
    const helped = run(until(lit), 80, press("clear"), createAssist("A"));
    const hit = helped.find((e) => e.type === "hit" && e.side === "A");
    expect(hit).toBeDefined();
    // Held until it is a good hit, not handed the best one: "Chuẩn" still has to be timed by hand.
    expect(hit && hit.type === "hit" && hit.grade).toBe("good");

    const bare = run(until(lit), 80, press("clear"));
    expect(bare.some((e) => e.type === "miss" && e.side === "A")).toBe(true);
    expect(bare.some((e) => e.type === "hit" && e.side === "A")).toBe(false);
  });

  it("is a swing and a miss at once when it is far too early, not a swing that comes late", () => {
    const w = until(incoming);
    const events = run(w, 1, press("smash"), createAssist("A"));
    expect(events.some((e) => e.type === "swing" && e.side === "A")).toBe(true);
  });

  it("gives every button the same head start", () => {
    for (const action of ["clear", "drop", "smash", "drive"] as const) {
      const w = until((w) => incoming(w) && pressWouldConnect(w, "A"));
      const events = run(w, 90, press(action), createAssist("A"));
      expect(events.some((e) => e.type === "hit" && e.side === "A"), action).toBe(true);
    }
  });
});

// Every test here plays five whole matches, and since a dive saves the low shuttles a late press used to miss, the
// rallies in them are about twice as long as they were. On the CI runner a match takes over a second, so these get
// more than the usual five seconds.
describe("following the ring at a person's speed", { timeout: 30_000 }, () => {
  // Measured in the play-test of 2026-12-25, before the ring was moved forward: a press 200 ms after the ring lit
  // was clean 36% of the time and a miss 30%, and that player lost to the easy computer.
  it("is clean nearly every time when pressed as it lights", () => {
    const r = play({ delay: 0, assisted: true });
    expect(r.grades.length).toBeGreaterThan(200);
    expect(r.miss).toBeLessThan(0.05);
    expect(r.clean).toBeGreaterThan(0.9);
  });

  it("is still clean most of the time 200 ms later, and 300 ms later", () => {
    // Before there were dives, what was left to miss at 200 ms were the fast, flat shots: over five matches clean
    // 87 in a hundred and a miss 11, and at 300 ms clean 67 and a miss 28. A late press at a low shuttle is now a
    // dive, and the dive saves it. Measured over the same five matches on 2026-12-28: at 200 ms clean 99 to 100 in
    // a hundred, a miss at most 1; at 300 ms clean 97 to 100, a miss at most 2. The limits sit under the worst
    // single match, not on the average.
    const at200 = play({ delay: 0.2, assisted: true });
    expect(at200.clean).toBeGreaterThan(0.95);
    expect(at200.miss).toBeLessThan(0.04);
    const at300 = play({ delay: 0.3, assisted: true });
    expect(at300.clean).toBeGreaterThan(0.9);
    expect(at300.miss).toBeLessThan(0.08);
  });

  it("seldom throws the player who presses as it lights: the feet were getting there", () => {
    // The ring lights as soon as a dive could reach, which is before a stroke on the feet can. A press made then is
    // held while the player is still running at the shuttle, and most of the time the feet arrive. Given at once,
    // as it was at first, it made a dive of 18 to 24 hits in a hundred, each one costing a moment on the floor.
    // Measured over five matches on 2026-12-28: 4 to 8 in a hundred.
    const followed = play({ delay: 0, assisted: true });
    expect(followed.dives).toBeGreaterThan(0);
    expect(followed.dives).toBeLessThan(0.12);
  });

  it("is what makes the early ring true: taken as they are, presses made as it lights swing through air", () => {
    const bare = play({ delay: 0, assisted: false });
    // Measured: 99 in a hundred. The rest are shots so slow that the racket could nearly reach already.
    expect(bare.miss).toBeGreaterThan(0.6);
  });

  it("does not hand out the best grade: that takes a press timed by hand", () => {
    // A held press is let go at the early edge of "Tốt". The feet are still moving, which now and then carries it
    // into "Chuẩn"; measured over five matches that is 5 presses in a hundred.
    const followed = play({ delay: 0, assisted: true }).perfect;
    expect(followed).toBeLessThan(0.3);
    // Pressed when the racket can first reach, which is where the ring used to light and where the timing a person
    // learns ends up, more than half are "Chuẩn" (65 in a hundred over five matches).
    const timed = play({ delay: EARLY_PRESS, assisted: true }).perfect;
    expect(timed).toBeGreaterThan(0.45);
    expect(timed).toBeGreaterThan(followed * 2);
  });
});

describe("a press the match cannot take yet", () => {
  it("made just before the next serve becomes the serve", () => {
    const w = until((w) => w.phase === "point" && w.score.server === "A" && w.phaseUntil - w.time < 0.15 && w.phaseUntil - w.time > 0.05);
    const events = run(w, 60, press("clear"), createAssist("A"));
    expect(events.some((e) => e.type === "swing" && e.side === "A")).toBe(true);
  });

  it("made long before the next serve is forgotten", () => {
    const w = until((w) => w.phase === "point" && w.score.server === "A" && w.phaseUntil - w.time > 1);
    const events = run(w, Math.round(2.5 / DT), press("clear"), createAssist("A"));
    expect(events.some((e) => e.type === "swing" && e.side === "A")).toBe(false);
  });

  it("made straight after the player's own hit is let go, not swung at nothing", () => {
    // A double tap. The match has always ignored the second one, because the racket is still busy; held and then
    // played, it would be a swing at a shuttle already on its way back, and half a second of slow feet.
    const w = until((w) => incoming(w) && pressWouldConnect(w, "A"));
    const assist = createAssist("A");
    const first = run(w, 1, press("drop"), assist);
    const struck = () => first.some((e) => e.type === "hit" && e.side === "A");
    for (let i = 0; i < 80 && !struck(); i += 1) first.push(...stepWorld(w, { A: assist.apply(w, NO_INPUT), B: NO_INPUT }));
    expect(struck()).toBe(true);
    const stroke = w.players.A.stroke!;
    expect(stroke).not.toBeNull();
    while (stroke.endsAt - w.time > 0.1) stepWorld(w, { A: assist.apply(w, NO_INPUT), B: NO_INPUT });
    const second = run(w, 60, press("drop"), assist);
    expect(second.filter((e) => e.type === "swing" && e.side === "A")).toHaveLength(0);
  });

  it("made while the racket is still coming back from a miss is played as soon as it is free", () => {
    const w = until(incoming);
    const assist = createAssist("A");
    // A swing at nothing, then a second press just before the racket is back.
    run(w, 1, press("drive"), assist);
    const stroke = w.players.A.stroke!;
    expect(stroke).not.toBeNull();
    while (stroke.endsAt - w.time > 0.1) stepWorld(w, { A: assist.apply(w, NO_INPUT), B: NO_INPUT });
    const events = run(w, 30, press("drive"), assist);
    expect(events.filter((e) => e.type === "swing" && e.side === "A")).toHaveLength(1);
  });
});
