import { describe, expect, it } from "vitest";
import { createAssist } from "../src/app/assist";
import { LOOKS } from "../src/render/character/looks";
import { createAnimator, stepAnimator } from "../src/render/character/pose";
import { predictFlight } from "../src/sim/ballistics";
import { idealPoint, JUMP, liftFor, MAX_CONTACT_HEIGHT } from "../src/sim/contact";
import { NO_INPUT, type Action, type PlayerInput } from "../src/sim/player";
import { FORMATS } from "../src/sim/rules";
import { DT } from "../src/sim/shuttle";
import { createWorld, pressWouldConnect, shuttleAt, stepWorld, swingWouldReach, WINDUP, windupFor, type World, type WorldEvent } from "../src/sim/world";

const idle = { A: NO_INPUT, B: NO_INPUT };
const press = (action: Action): PlayerInput => ({ right: 0, forward: 0, action });

/** B has cleared and the shuttle is coming almost straight down on A's side from well above anybody's reach. */
function highShuttle(): World {
  const w = createWorld({ format: FORMATS.quick, seed: 3, firstServer: "B" });
  stepWorld(w, { A: NO_INPUT, B: press("clear") });
  while (w.phase === "serve") stepWorld(w, idle);
  w.shuttle.pos = { x: 0.3, y: 6.5, z: 4.2 };
  w.shuttle.vel = { x: 0, y: -1, z: 0.5 };
  w.flight = predictFlight(w.shuttle.pos, w.shuttle.vel);
  w.flightStart = w.time;
  return w;
}

/**
 * Lets the shuttle fall until a press of `action` made now would meet it `height` metres up, and stands A where
 * that stroke is at its best: under the shuttle, with the feet on the floor or in the air as the stroke will be.
 */
function standUnder(w: World, action: Action, height: number) {
  const meetNow = () => shuttleAt(w, w.time + DT + windupFor(WINDUP[action]));
  while (meetNow().y > height) stepWorld(w, idle);
  const meet = meetNow();
  const own = idealPoint({ x: 0, y: 0, z: 0 }, 1, "overhead", "fore");
  const p = w.players.A;
  p.pos = { x: meet.x - own.x, y: 0, z: meet.z - own.z };
  p.vel = { x: 0, y: 0, z: 0 };
  return { p, meet };
}

/** Presses, then lets the match run until the racket has come through. */
function swing(w: World, action: Action): WorldEvent[] {
  const events = stepWorld(w, { A: press(action), B: NO_INPUT });
  while (w.players.A.stroke && !w.players.A.stroke.resolved) events.push(...stepWorld(w, idle));
  return events;
}
const outcome = (events: WorldEvent[]) => events.find((e) => (e.type === "hit" || e.type === "miss") && e.side === "A");

describe("who jumps, and when", () => {
  it("only a smash, and only at a shuttle that is still high when the racket comes through", () => {
    expect(liftFor("smash", JUMP.from)).toBe(JUMP.lift);
    expect(liftFor("smash", JUMP.from - 0.01)).toBe(0);
    for (const action of ["clear", "drop", "drive"] as const) expect(liftFor(action, 3.2)).toBe(0);
  });

  it("is not asked for: a smash pressed under a shuttle above standing reach is taken in the air and struck", () => {
    const w = highShuttle();
    const { p, meet } = standUnder(w, "smash", MAX_CONTACT_HEIGHT + 0.25);
    // Too high for anybody whose feet are on the floor.
    expect(meet.y).toBeGreaterThan(MAX_CONTACT_HEIGHT);
    expect(swingWouldReach(w, "A", "smash")).toBe(true);
    const hit = outcome(swing(w, "smash"));
    expect(p.stroke?.lift).toBe(JUMP.lift);
    expect(hit).toMatchObject({ type: "hit", shot: "smash" });
    if (hit?.type === "hit") expect(hit.at.y).toBeGreaterThan(MAX_CONTACT_HEIGHT);
  });

  it("is what gets the racket there: from the same spot every other button swings under the shuttle", () => {
    for (const action of ["clear", "drop", "drive"] as const) {
      const w = highShuttle();
      const { p } = standUnder(w, action, MAX_CONTACT_HEIGHT + 0.25);
      expect(swingWouldReach(w, "A", action), action).toBe(false);
      expect(outcome(swing(w, action))?.type, action).toBe("miss");
      expect(p.stroke?.lift, action).toBe(0);
    }
  });

  it("keeps the feet on the floor for a smash at a shuttle within standing reach", () => {
    const w = highShuttle();
    const { p } = standUnder(w, "smash", 2.45);
    const hit = outcome(swing(w, "smash"));
    expect(p.stroke?.lift).toBe(0);
    expect(hit).toMatchObject({ type: "hit", shot: "smash" });
    // And nothing holds the feet afterwards.
    expect(p.lockedUntil).toBeLessThanOrEqual(w.time);
  });
});

describe("what a jump buys and costs", () => {
  const smashFrom = (height: number) => {
    const w = highShuttle();
    const { p } = standUnder(w, "smash", height);
    const hit = outcome(swing(w, "smash"));
    if (hit?.type !== "hit") throw new Error(`no hit at ${height} m`);
    return { w, p, hit, down: -w.shuttle.vel.y / Math.hypot(w.shuttle.vel.x, w.shuttle.vel.y, w.shuttle.vel.z) };
  };

  it("strikes the shuttle harder and more steeply than a smash from the floor, for the same grade", () => {
    const jumped = smashFrom(2.45 + JUMP.lift);
    const stood = smashFrom(2.45);
    expect(jumped.hit.grade).toBe(stood.hit.grade);
    expect(jumped.hit.speed).toBeGreaterThan(stood.hit.speed * 1.04);
    expect(jumped.down).toBeGreaterThan(stood.down + 0.03);
    // Both come down in court.
    for (const s of [jumped, stood]) expect(Math.abs(s.w.flight!.landing.z)).toBeLessThan(6.7);
  });

  it("is as good taken early and high as taken late: anywhere in the band above the raised point is 'Chuẩn'", () => {
    // It used to be that the earliest jump, which meets the shuttle highest, could only ever be "Tốt".
    for (const height of [2.45 + JUMP.lift, 2.45 + JUMP.lift + JUMP.band / 2, 2.45 + JUMP.lift + JUMP.band]) {
      expect(smashFrom(height).hit.grade, `${height} m`).toBe("perfect");
    }
  });

  it("holds the feet for a moment on landing, hit or miss", () => {
    const { w, p } = smashFrom(2.45 + JUMP.lift);
    expect(p.lockedUntil - w.time).toBeCloseTo(JUMP.lock, 5);

    const missed = highShuttle();
    const m = standUnder(missed, "smash", 3.2);
    stepWorld(missed, { A: press("smash"), B: NO_INPUT });
    expect(m.p.stroke?.lift).toBe(JUMP.lift);
    // The player has jumped and cannot take it back; the shuttle is somewhere else when the racket comes through.
    m.p.pos.x += 3;
    const events: WorldEvent[] = [];
    while (m.p.stroke && !m.p.stroke.resolved) events.push(...stepWorld(missed, idle));
    expect(outcome(events)?.type).toBe("miss");
    expect(m.p.lockedUntil - missed.time).toBeCloseTo(JUMP.lock, 5);
  });
});

describe("the ring and a held press, for a smash at a high shuttle", () => {
  it("give the press when the jump can reach, and the stroke they promise is the one that is played", () => {
    const w = highShuttle();
    // Stand where the shuttle will pass the jump's best point.
    let t = w.time;
    while (shuttleAt(w, t).y > 2.45 + JUMP.lift) t += DT;
    const pass = shuttleAt(w, t);
    const own = idealPoint({ x: 0, y: 0, z: 0 }, 1, "overhead", "fore");
    const p = w.players.A;
    p.pos = { x: pass.x - own.x, y: 0, z: pass.z - own.z };
    const assist = createAssist("A");
    // A person presses as the ring lights.
    while (!pressWouldConnect(w, "A")) stepWorld(w, { A: assist.apply(w, NO_INPUT), B: NO_INPUT });
    const events = stepWorld(w, { A: assist.apply(w, press("smash")), B: NO_INPUT });
    for (let i = 0; i < 120 && !outcome(events); i += 1) events.push(...stepWorld(w, { A: assist.apply(w, NO_INPUT), B: NO_INPUT }));
    const hit = outcome(events);
    expect(hit).toMatchObject({ type: "hit", shot: "smash" });
    if (hit?.type === "hit") {
      expect(["good", "perfect"]).toContain(hit.grade);
      // Taken in the air, higher than any racket reaches from the floor: a ring that did not know about the jump
      // would have waited for the shuttle to fall into standing reach.
      expect(hit.at.y).toBeGreaterThan(MAX_CONTACT_HEIGHT);
    }
    expect(p.stroke?.lift).toBe(JUMP.lift);
  });
});

describe("how a jumped smash is drawn", () => {
  const pelvisAtContact = (height: number) => {
    const w = highShuttle();
    const { p } = standUnder(w, "smash", height);
    const a = createAnimator(LOOKS["ti-lua"].build);
    stepWorld(w, { A: press("smash"), B: NO_INPUT });
    let top = 0;
    while (p.stroke && !p.stroke.resolved) {
      stepWorld(w, idle);
      top = Math.max(top, stepAnimator(a, p, 1, w, DT).pelvis.y);
    }
    return top;
  };

  it("lifts the body clearly higher than a smash from the floor", () => {
    expect(pelvisAtContact(2.45 + JUMP.lift)).toBeGreaterThan(pelvisAtContact(2.45) + 0.25);
  });
});
