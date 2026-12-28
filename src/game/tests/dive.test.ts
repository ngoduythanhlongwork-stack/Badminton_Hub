import { describe, expect, it } from "vitest";
import { createAssist } from "../src/app/assist";
import { LOOKS } from "../src/render/character/looks";
import { createAnimator, stepAnimator, type Build, type Pose } from "../src/render/character/pose";
import { AI, createAi } from "../src/sim/ai";
import { predictFlight, sampleFlight } from "../src/sim/ballistics";
import { DIVE, diveTo, handFor, idealPoint, judgeContact, REACH } from "../src/sim/contact";
import { BOUNDS, MOVE, NO_INPUT, type Action, type PlayerInput } from "../src/sim/player";
import { FORMATS } from "../src/sim/rules";
import { DT } from "../src/sim/shuttle";
import { dist, type Vec3 } from "../src/sim/vec";
import { createWorld, pressWouldConnect, shuttleAt, stepWorld, swingWouldReach, WINDUP, windupFor, type World, type WorldEvent } from "../src/sim/world";

const idle = { A: NO_INPUT, B: NO_INPUT };
const press = (action: Action): PlayerInput => ({ right: 0, forward: 0, action });
const move = (right: number, forward: number): PlayerInput => ({ right, forward, action: null });
const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

/**
 * B has served short and the shuttle is coming down low on A's side. A is stood so that the shuttle a press made
 * now would meet is `beyond` metres past the reach of an ordinary underarm stroke, straight ahead towards the net.
 */
function lowShuttle(beyond: number, action: Action = "clear", seed = 3) {
  const w = createWorld({ format: FORMATS.quick, seed, firstServer: "B" });
  stepWorld(w, { A: NO_INPUT, B: press("drop") });
  while (w.phase === "serve") stepWorld(w, idle);
  const meetNow = () => shuttleAt(w, w.time + DT + windupFor(WINDUP[action]));
  while (!(meetNow().z > 0 && meetNow().y < 0.6 && w.shuttle.vel.y < 0)) stepWorld(w, idle);
  const meet = meetNow();
  const own = idealPoint({ x: 0, y: 0, z: 0 }, 1, "under", "fore");
  const dy = meet.y - own.y;
  const away = Math.sqrt((REACH.under + beyond) ** 2 - dy * dy);
  const p = w.players.A;
  p.pos = { x: meet.x - own.x, y: 0, z: meet.z - own.z + away };
  p.vel = { x: 0, y: 0, z: 0 };
  return { w, p, meet, from: { ...p.pos } };
}

/** Presses, then lets the match run until the racket has come through. */
function swing(w: World, action: Action = "clear"): WorldEvent[] {
  const events = stepWorld(w, { A: press(action), B: NO_INPUT });
  while (w.players.A.stroke && !w.players.A.stroke.resolved) events.push(...stepWorld(w, idle));
  return events;
}
const outcome = (events: WorldEvent[]) => events.find((e) => (e.type === "hit" || e.type === "miss") && e.side === "A");

describe("where a dive goes", () => {
  const pos: Vec3 = { x: 0.5, y: 0, z: 4 };
  const best = idealPoint(pos, 1, "under", "fore");
  const ahead = (metres: number, y = 0.4): Vec3 => ({ x: best.x, y, z: best.z - metres });

  it("is not needed for a shuttle an ordinary stroke reaches", () => {
    expect(diveTo(pos, 1, ahead(REACH.under - 0.2))).toBeNull();
  });

  it("puts the feet where the racket meets the shuttle near enough for a good hit, and no nearer", () => {
    const meet = ahead(1.9);
    const to = diveTo(pos, 1, meet)!;
    expect(to).not.toBeNull();
    // Towards the shuttle, and not further than a body can be thrown.
    expect(to.z).toBeLessThan(pos.z);
    expect(to.far).toBeLessThanOrEqual(DIVE.far + 1e-9);
    expect(to.far).toBeCloseTo(flat(to, pos), 9);
    expect(dist(meet, idealPoint({ x: to.x, y: 0, z: to.z }, 1, "under", "fore"))).toBeCloseTo(DIVE.meetAt, 6);
  });

  it("is not made for a shuttle too far away even so", () => {
    expect(diveTo(pos, 1, ahead(REACH.under + DIVE.far + 0.6))).toBeNull();
  });

  it("is only for a low shuttle: nobody dives at one coming past at shoulder height, or at one already down", () => {
    expect(diveTo(pos, 1, ahead(1.9, 1.4))).toBeNull();
    expect(diveTo(pos, 1, ahead(1.9, 2.4))).toBeNull();
    expect(diveTo(pos, 1, ahead(1.9, 0.02))).toBeNull();
  });

  it.each([1, -1] as const)("never lands under the net or outside the hall, at end %i", (end) => {
    for (let x = -4.5; x <= 4.5; x += 0.5) {
      for (let depth = 0.1; depth <= 8.5; depth += 0.3) {
        for (const from of [{ x: 0, y: 0, z: end * 1.2 }, { x: 3.6 * end, y: 0, z: end * 6.9 }]) {
          const to = diveTo(from, end, { x, y: 0.3, z: depth * end });
          if (!to) continue;
          expect(to.z * end).toBeGreaterThanOrEqual(BOUNDS.minDepth - 1e-9);
          expect(to.z * end).toBeLessThanOrEqual(BOUNDS.maxDepth + 1e-9);
          expect(Math.abs(to.x)).toBeLessThanOrEqual(BOUNDS.maxAcross + 1e-9);
          // And from there the racket really does get to it.
          const hand = (x - from.x) * end >= -0.15 ? "fore" : "back";
          expect(dist({ x, y: 0.3, z: depth * end }, idealPoint({ x: to.x, y: 0, z: to.z }, end, "under", hand))).toBeLessThanOrEqual(REACH.under + 1e-9);
        }
      }
    }
  });
});

describe("a dive in a rally", () => {
  it("saves a low shuttle that an ordinary stroke would have missed", () => {
    const { w, p, meet, from } = lowShuttle(0.5);
    // This is the whole point: from here, before there were dives, the swing was a miss.
    expect(dist(meet, idealPoint(p.pos, 1, "under", "fore"))).toBeGreaterThan(REACH.under);
    expect(swingWouldReach(w, "A", "clear")).toBe(true);
    const plan = diveTo(p.pos, 1, meet)!;
    const events = swing(w);
    const hit = outcome(events);
    expect(hit?.type).toBe("hit");
    // The body went to the shuttle: thrown, in the time of the wind-up, faster than anybody runs.
    expect(flat(p.pos, { x: plan.x, z: plan.z })).toBeLessThan(0.01);
    expect(flat(p.pos, from)).toBeGreaterThan(0.5);
    expect(flat(p.pos, from) / windupFor(WINDUP.clear)).toBeGreaterThan(MOVE.maxSpeed);
    // And the shuttle goes back over the net.
    expect(w.lastHitter).toBe("A");
    expect(w.flight!.landing.z).toBeLessThan(0);
  });

  it("is never 'Chuẩn', however it is timed: the best grade is for getting there on one's feet", () => {
    const grades = new Set<string>();
    for (const action of ["clear", "drop", "drive", "smash"] as const) {
      for (const beyond of [0.1, 0.4, 0.8]) {
        for (const seed of [3, 4, 5, 6]) {
          const { w } = lowShuttle(beyond, action, seed);
          if (!w.players.A.stroke && !swingWouldReach(w, "A", action)) continue;
          const hit = outcome(swing(w, action));
          if (hit?.type === "hit") grades.add(hit.grade);
        }
      }
    }
    expect(grades.has("good")).toBe(true);
    expect(grades.has("perfect")).toBe(false);
  });

  it("is held to Tốt even when the racket meets a fast shuttle at its very best moment", () => {
    // A shuttle dropping almost straight down never passes close enough to a diver for "Chuẩn", so it cannot show
    // the limit. A flat one driven at the diver can: left alone, this contact would be graded "Chuẩn".
    for (const beyond of [0.3, 0.6, 0.9]) {
      const { w, p } = lowShuttle(0.5, "drive");
      w.shuttle.pos = { x: 0.3, y: 0.7, z: 0.8 };
      w.shuttle.vel = { x: 0, y: 0.5, z: 24 };
      const incoming = predictFlight(w.shuttle.pos, w.shuttle.vel);
      w.flight = incoming;
      w.flightStart = w.time;
      const sent = w.time;
      const meet = shuttleAt(w, w.time + DT + windupFor(WINDUP.drive));
      const own = idealPoint({ x: 0, y: 0, z: 0 }, 1, "under", "fore");
      p.pos = { x: meet.x - own.x, y: 0, z: meet.z - own.z + Math.sqrt((REACH.under + beyond) ** 2 - (meet.y - own.y) ** 2) };
      p.vel = { x: 0, y: 0, z: 0 };

      const hit = outcome(swing(w, "drive"));
      expect(p.stroke?.dive, `${beyond} m`).not.toBeNull();
      if (hit?.type !== "hit") throw new Error(`no hit at ${beyond} m`);
      const ideal = idealPoint(p.pos, 1, "under", handFor(p.pos, 1, hit.at));
      const untouched = judgeContact(ideal, REACH.under, hit.at, w.time, (t) => sampleFlight(incoming, t - sent));
      expect(untouched.grade, `${beyond} m`).toBe("perfect");
      expect(hit.grade, `${beyond} m`).toBe("good");
    }
  });

  it("costs the same moment on the floor when the dive misses", () => {
    const { w, p } = lowShuttle(0.5);
    stepWorld(w, { A: press("clear"), B: NO_INPUT });
    expect(p.stroke?.dive).not.toBeNull();
    // The shuttle is somewhere else by the time the racket comes through, as after a touch of the net.
    w.shuttle.pos = { ...w.shuttle.pos, x: w.shuttle.pos.x + 3 };
    const events: WorldEvent[] = [];
    while (p.stroke && !p.stroke.resolved) events.push(...stepWorld(w, idle));
    expect(outcome(events)?.type).toBe("miss");
    expect(p.lockedUntil).toBeCloseTo(w.time + DIVE.lock, 6);
    expect(Math.hypot(p.vel.x, p.vel.z)).toBeLessThanOrEqual(DIVE.slide + 1e-9);
  });

  it("leaves the diver on the floor, not sliding on, when the shuttle comes down before the racket gets to it", () => {
    const { w, p } = lowShuttle(0.5);
    stepWorld(w, { A: press("clear"), B: NO_INPUT });
    expect(p.stroke?.dive).not.toBeNull();
    w.shuttle.pos = { ...w.shuttle.pos, y: 0.01 };
    const events: WorldEvent[] = [];
    while (w.phase === "rally") events.push(...stepWorld(w, idle));
    expect(events.some((e) => e.type === "point")).toBe(true);
    expect(outcome(events)?.type).toBe("miss");
    expect(p.lockedUntil).toBeCloseTo(w.time + DIVE.lock, 6);
    expect(Math.hypot(p.vel.x, p.vel.z)).toBeLessThanOrEqual(DIVE.slide + 1e-9);
  });

  it("costs the player a moment on the floor: no running and no second swing until they are up", () => {
    const { w, p } = lowShuttle(0.5);
    swing(w);
    const down = w.time;
    expect(p.lockedUntil).toBeCloseTo(down + DIVE.lock, 6);
    // The slide dies away at once; after that, holding a direction moves nobody.
    for (let i = 0; i < 12; i += 1) stepWorld(w, { A: move(1, -1), B: NO_INPUT });
    const lying = { ...p.pos };
    let swings = 0;
    while (w.time < p.lockedUntil - 2 * DT) {
      swings += stepWorld(w, { A: { right: 1, forward: -1, action: "clear" }, B: NO_INPUT }).filter((e) => e.type === "swing" && e.side === "A").length;
    }
    expect(flat(p.pos, lying)).toBeLessThan(0.02);
    expect(swings).toBe(0);
    // Up again: the feet answer.
    for (let i = 0; i < 40; i += 1) stepWorld(w, { A: move(1, -1), B: NO_INPUT });
    expect(flat(p.pos, lying)).toBeGreaterThan(0.5);
  });

  it("is not made when the shuttle is within ordinary reach: the stroke is played standing", () => {
    const { w, p, from } = lowShuttle(-0.5);
    const events = swing(w);
    expect(outcome(events)?.type).toBe("hit");
    expect(events.every((e) => e.type !== "miss")).toBe(true);
    expect(flat(p.pos, from)).toBeLessThan(0.05);
    expect(p.lockedUntil).toBeLessThan(w.time + DIVE.lock - 0.2);
  });

  it("does not turn a shuttle that is simply too far into a hit: the swing misses and nobody is thrown", () => {
    const { w, p, from } = lowShuttle(DIVE.far + 0.8);
    expect(swingWouldReach(w, "A", "clear")).toBe(false);
    expect(pressWouldConnect(w, "A")).toBe(false);
    const events = swing(w);
    expect(outcome(events)?.type).toBe("miss");
    expect(flat(p.pos, from)).toBeLessThan(0.05);
  });

  it("lights the press-now ring for a shuttle only a dive can reach, and the ring keeps its promise", () => {
    const { w } = lowShuttle(0.6);
    expect(pressWouldConnect(w, "A")).toBe(true);
    expect(outcome(swing(w))?.type).toBe("hit");
  });

  it("stops short of the net however near it the shuttle drops", () => {
    for (const seed of [3, 4, 5, 6, 7, 8]) {
      const { w, p } = lowShuttle(0.9, "drop", seed);
      // As close to the net as a player may stand, facing a shuttle falling just over it.
      p.pos.z = Math.max(BOUNDS.minDepth, p.pos.z - 1.2);
      swing(w, "drop");
      for (let i = 0; i < 30; i += 1) stepWorld(w, idle);
      expect(p.pos.z).toBeGreaterThanOrEqual(BOUNDS.minDepth - 1e-9);
    }
  });
});

describe("a press made early at a low shuttle, with the help a person gets", () => {
  /**
   * The press is made now and goes through the helper; the direction keys are kept down until the racket has come
   * through. `forward` is 1 for a player already running at the net, -1 for one running away from it; `right`
   * likewise across the court. Without `helped` the press is taken as it is.
   */
  function held(beyond: number, right: number, forward: number, seed: number, helped = true) {
    const { w, p } = lowShuttle(beyond, "clear", seed);
    const keys = Math.hypot(right, forward);
    if (keys > 0) p.vel = { x: (right / keys) * MOVE.maxSpeed, y: 0, z: (-forward / keys) * MOVE.maxSpeed };
    const assist = createAssist("A");
    const pressedAt = w.time;
    let swungAfter = -1;
    let dived = false;
    let result: WorldEvent | undefined;
    for (let i = 0; i < 120 && !result; i += 1) {
      const raw: PlayerInput = { right, forward, action: i === 0 ? "clear" : null };
      const events = stepWorld(w, { A: helped ? assist.apply(w, raw) : raw, B: NO_INPUT });
      if (events.some((e) => e.type === "swing" && e.side === "A")) {
        swungAfter = w.time - pressedAt;
        dived = p.stroke?.dive != null;
      }
      result = outcome(events);
    }
    return { grade: result?.type === "hit" ? result.grade : (result?.type ?? "nothing"), dived, swungAfter, lockedFor: p.lockedUntil - w.time };
  }
  const SEEDS = [3, 4, 5, 6, 7, 8];
  const WAYS: [name: string, right: number, forward: number][] = [
    ["standing still", 0, 0],
    ["at the net", 0, 1],
    ["forward and a little right", 0.5, 1],
    ["forward and right", 1, 1],
    ["forward and left", -1, 1],
    ["mostly sideways", 1, 0.3],
    ["sideways", 1, 0],
    ["away from the net", 0, -1],
    ["away and right", 1, -1],
  ];

  it("is held for a player who is nearly there, and played on the feet", () => {
    for (const seed of SEEDS) {
      // Taken as it is, this press is a dive: the shuttle is 0.1 m past the racket.
      const once = held(0.1, 0, 1, seed, false);
      expect(once.dived, `seed ${seed}`).toBe(true);

      const run = held(0.1, 0, 1, seed);
      expect(["good", "perfect"], `seed ${seed}`).toContain(run.grade);
      expect(run.dived, `seed ${seed}`).toBe(false);
      // Nobody is on the floor afterwards.
      expect(run.lockedFor, `seed ${seed}`).toBeLessThan(DIVE.lock - 0.2);
    }
  });

  it.each(WAYS)("is never kept back into a worse stroke than the dive it had: %s", (_name, right, forward) => {
    // Every one of these presses, taken as it is, is a dive that saves the shuttle with "Tốt". Kept back for the
    // feet, it is given too late if they do not get there: within reach by then, but far from a good stroke.
    for (const seed of SEEDS) {
      for (const beyond of [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9]) {
        expect(held(beyond, right, forward, seed, false).grade, `as it is: seed ${seed}, ${beyond} m`).toBe("good");
        expect(["good", "perfect"], `seed ${seed}, ${beyond} m`).toContain(held(beyond, right, forward, seed).grade);
      }
    }
  });

  it.each([WAYS[0]!, WAYS[6]!, WAYS[7]!])("is a dive at once for a player whose feet are not taking them there: %s", (_name, right, forward) => {
    for (const seed of SEEDS) {
      for (const beyond of [0.4, 0.6, 0.9]) {
        const run = held(beyond, right, forward, seed);
        expect(run.dived, `seed ${seed}, ${beyond} m`).toBe(true);
        expect(run.swungAfter, `seed ${seed}, ${beyond} m`).toBeLessThan(2 * DT + 1e-9);
      }
    }
  });
});

describe("the computer player", () => {
  /** How many dives two easy computer players make between them in a few quick matches. */
  const dives = (chance: number): number => {
    const usual = AI.easy.dive;
    AI.easy.dive = chance;
    try {
      let count = 0;
      for (let seed = 1; seed <= 6; seed += 1) {
        const w = createWorld({ format: FORMATS.quick, seed, firstServer: "A" });
        const ais = { A: createAi("A", "easy", seed * 31 + 1), B: createAi("B", "easy", seed * 57 + 2) };
        while (w.phase !== "over" && w.time < 900) {
          for (const e of stepWorld(w, { A: ais.A.update(w), B: ais.B.update(w) })) {
            if (e.type === "swing" && w.players[e.side].stroke?.dive) count += 1;
          }
        }
      }
      return count;
    } finally {
      AI.easy.dive = usual;
    }
  };

  it("dives too, by the same rule, and on 'Dễ' lets most of those shuttles go", () => {
    const never = dives(0);
    const always = dives(1);
    const usual = dives(AI.easy.dive);
    // The chance is taken on the step before the stroke starts, and one step of running can tip a press at the edge
    // of ordinary reach into a dive: with no chance at all there is still, very rarely, one.
    expect(never).toBeLessThanOrEqual(1);
    expect(always).toBeGreaterThan(20);
    expect(usual).toBeGreaterThan(0);
    expect(usual).toBeLessThan(always * 0.7);
    // The easy opponent is the one that stays on its feet.
    expect(AI.easy.dive).toBeLessThan(AI.normal.dive);
    // Eighteen quick matches: two seconds on the CI runner, so not left to the usual five-second limit.
  }, 20_000);
});

describe("a dive as it is drawn", () => {
  const bones = (pose: Pose, b: Build): [string, number, number][] => [
    ["thigh L", dist(pose.hip.L, pose.knee.L), b.thigh],
    ["thigh R", dist(pose.hip.R, pose.knee.R), b.thigh],
    ["shin L", dist(pose.knee.L, pose.foot.L), b.shin],
    ["shin R", dist(pose.knee.R, pose.foot.R), b.shin],
    ["upper arm L", dist(pose.shoulder.L, pose.elbow.L), b.upperArm],
    ["upper arm R", dist(pose.shoulder.R, pose.elbow.R), b.upperArm],
    ["forearm L", dist(pose.elbow.L, pose.hand.L), b.forearm],
    ["forearm R", dist(pose.elbow.R, pose.hand.R), b.forearm],
    ["racket", dist(pose.hand.R, pose.racketHead), b.racket],
    ["trunk", dist(pose.pelvis, pose.chest), b.torso],
  ];

  it.each(Object.values(LOOKS).map((look) => look.build))("the body goes down flat with the racket on the shuttle, and gets up again", (build) => {
    const { w, p } = lowShuttle(0.7);
    const a = createAnimator(build);
    let pose = stepAnimator(a, p, 1, w, DT);
    const standing = pose.chest.y;
    let events = stepWorld(w, { A: press("clear"), B: NO_INPUT });
    pose = stepAnimator(a, p, 1, w, DT);
    const check = () => {
      for (const [name, drawn, real] of bones(pose, build)) expect(drawn, name).toBeCloseTo(real, 3);
      for (const joint of [pose.pelvis, pose.chest, pose.head, pose.hand.L, pose.hand.R, pose.foot.L, pose.foot.R, pose.knee.L, pose.knee.R]) expect(joint.y).toBeGreaterThanOrEqual(-0.005);
    };
    check();
    while (!events.some((e) => e.type === "hit" && e.side === "A")) {
      events = stepWorld(w, idle);
      pose = stepAnimator(a, p, 1, w, DT);
      check();
      if (events.some((e) => e.type === "miss")) throw new Error("the dive missed");
    }
    const hit = events.find((e) => e.type === "hit")!;
    if (hit.type === "hit") expect(dist(pose.racketHead, hit.at)).toBeLessThan(0.05);
    // Down: the chest is well under half its standing height, ahead of the hips, and the feet trail behind them.
    expect(pose.chest.y).toBeLessThan(standing * 0.5);
    expect(pose.chest.z).toBeLessThan(pose.pelvis.z - 0.2);
    expect(Math.min(pose.foot.L.z, pose.foot.R.z)).toBeGreaterThan(pose.pelvis.z + 0.4);
    // Up again by the time the feet can move.
    while (w.time < p.lockedUntil + 0.25 && w.phase === "rally") {
      stepWorld(w, idle);
      pose = stepAnimator(a, p, 1, w, DT);
      check();
    }
    expect(pose.chest.y).toBeGreaterThan(standing * 0.85);
  });
});
