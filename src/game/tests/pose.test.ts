import { describe, expect, it } from "vitest";
import { createGait, stepGait } from "../src/render/character/gait";
import { LOOKS } from "../src/render/character/looks";
import { createAnimator, setMood, stepAnimator, type Build, type Pose } from "../src/render/character/pose";
import { createAi } from "../src/sim/ai";
import { idealPoint } from "../src/sim/contact";
import { NO_INPUT, type Action, type PlayerInput } from "../src/sim/player";
import { FORMATS } from "../src/sim/rules";
import { DT } from "../src/sim/shuttle";
import { racketHeadAt } from "../src/sim/swing";
import { dist, type Vec3 } from "../src/sim/vec";
import { courtEnd, createWorld, stepWorld, swingWouldReach, type World } from "../src/sim/world";

const BUILDS = Object.values(LOOKS).map((look) => look.build);
const idle = { A: NO_INPUT, B: NO_INPUT };
const press = (action: Action): PlayerInput => ({ right: 0, forward: 0, action });
const move = (right: number, forward: number): PlayerInput => ({ right, forward, action: null });

/** A rally in progress with A free to run: B has served and the shuttle is in the air. */
function rally(seed = 3): World {
  const w = createWorld({ format: FORMATS.quick, seed, firstServer: "B" });
  stepWorld(w, { A: NO_INPUT, B: press("clear") });
  while (w.phase === "serve") stepWorld(w, idle);
  return w;
}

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
const every = (pose: Pose): Vec3[] => [pose.pelvis, pose.chest, pose.head, pose.racketHead, ...(["shoulder", "elbow", "hand", "hip", "knee", "foot"] as const).flatMap((j) => [pose[j].L, pose[j].R])];

describe("feet", () => {
  it.each(BUILDS)("a planted foot stays exactly where it landed while the player runs", (build) => {
    // This is what "no sliding" means. The drawn foot is the end of the leg, so the leg must also still reach it.
    const w = rally();
    const a = createAnimator(build);
    const anchor: Record<"L" | "R", Vec3 | null> = { L: null, R: null };
    let steps = 0;
    for (let t = 0; t < 1.5 && w.phase === "rally"; t += DT) {
      stepWorld(w, { A: move(t < 0.8 ? 1 : -1, t < 0.4 ? 0 : -1), B: NO_INPUT });
      const pose = stepAnimator(a, w.players.A, courtEnd(w, "A"), w, DT);
      for (const f of ["L", "R"] as const) {
        if (!pose.footPlanted[f]) {
          if (anchor[f]) steps += 1;
          anchor[f] = null;
          continue;
        }
        anchor[f] ??= { ...pose.foot[f] };
        expect(dist(pose.foot[f], anchor[f]!)).toBeLessThan(0.02);
        expect(pose.foot[f].y).toBeLessThan(0.02);
      }
    }
    // It really ran: several steps were taken.
    expect(steps).toBeGreaterThan(4);
  });

  it("takes longer strides the faster the body goes, and walks with a foot always down", () => {
    const strideAt = (speed: number) => {
      const g = createGait();
      const landings: number[] = [];
      let allUp = 0;
      for (let i = 0; i < 480; i += 1) {
        stepGait(g, { centre: { x: speed * i * DT, z: 0 }, right: { x: 0, z: 1 }, stance: 0.2, hipHalf: 0.09, reach: 0.5, airborne: false }, DT);
        if (g.plants.includes("L")) landings.push(g.feet.L.pos.x);
        if (!g.feet.L.planted && !g.feet.R.planted) allUp += 1;
      }
      const strides = landings.slice(1).map((x, i) => x - landings[i]!);
      return { stride: strides.reduce((s, x) => s + x, 0) / strides.length, allUp, count: strides.length };
    };
    const walk = strideAt(1.2);
    const run = strideAt(4.4);
    expect(walk.count).toBeGreaterThan(2);
    expect(walk.allUp).toBe(0);
    expect(run.stride).toBeGreaterThan(walk.stride * 1.5);
    expect(walk.stride).toBeGreaterThan(0.3);
    expect(run.stride).toBeLessThan(2.4);
  });

  it("does not shuffle when the stick is wiggled", () => {
    // Rocking left and right without getting anywhere moves the body a centimetre or two; feet that chased that
    // would look like tap-dancing. (Half a beat first, so the rocking is centred and the body does not drift.)
    const w = rally();
    const a = createAnimator(BUILDS[0]!);
    stepAnimator(a, w.players.A, 1, w, DT);
    const start = { L: { ...a.gait.feet.L.pos }, R: { ...a.gait.feet.R.pos } };
    for (let i = 0; i < 240 && w.phase === "rally"; i += 1) {
      stepWorld(w, { A: move(Math.floor((i + 3) / 6) % 2 === 0 ? 1 : -1, 0), B: NO_INPUT });
      const pose = stepAnimator(a, w.players.A, 1, w, DT);
      expect(pose.footPlanted).toEqual({ L: true, R: true });
    }
    expect(Math.abs(w.players.A.pos.x - a.gait.feet.L.pos.x)).toBeLessThan(0.4);
    expect(a.gait.feet.L.pos).toEqual(start.L);
    expect(a.gait.feet.R.pos).toEqual(start.R);
  });

  it("stands with the feet under the hips when nothing is asked of it", () => {
    const w = rally();
    const b = BUILDS[1]!;
    const a = createAnimator(b);
    let pose = stepAnimator(a, w.players.A, 1, w, DT);
    for (let i = 0; i < 60; i += 1) {
      stepWorld(w, idle);
      pose = stepAnimator(a, w.players.A, 1, w, DT);
    }
    for (const f of ["L", "R"] as const) {
      expect(Math.abs(pose.foot[f].x - pose.pelvis.x)).toBeLessThan(b.stance + 0.03);
      expect(Math.abs(pose.foot[f].z - pose.pelvis.z)).toBeLessThan(0.05);
    }
    expect(pose.face).toBe("neutral");
  });
});

describe("racket arm", () => {
  it.each(BUILDS.flatMap((b) => (["clear", "drop", "smash", "drive"] as const).map((action) => [action, b] as const)))(
    "the drawn racket is on the shuttle when a %s connects",
    (action, build) => {
      // The simulation says where the racket met the shuttle. A body that could not get its racket there would show a hit in thin air.
      const w = rally();
      const land = w.flight!.landing;
      w.players.A.pos = { x: land.x, y: 0, z: land.z };
      const a = createAnimator(build);
      while (!swingWouldReach(w, "A", action)) {
        stepWorld(w, idle);
        stepAnimator(a, w.players.A, 1, w, DT);
      }
      let events = stepWorld(w, { A: press(action), B: NO_INPUT });
      let pose = stepAnimator(a, w.players.A, 1, w, DT);
      while (!events.some((e) => e.type === "hit" && e.side === "A")) {
        events = stepWorld(w, idle);
        pose = stepAnimator(a, w.players.A, 1, w, DT);
        if (events.some((e) => e.type === "miss")) throw new Error("the stroke missed");
      }
      expect(dist(pose.racketHead, racketHeadAt(w.players.A, 1, w.time))).toBeLessThan(0.05);
      const hit = events.find((e) => e.type === "hit");
      if (hit?.type === "hit") expect(dist(pose.racketHead, hit.at)).toBeLessThan(0.05);
    },
  );

  it.each(BUILDS)("the drawn racket is on the shuttle at every hit of a match, serves included", (build) => {
    // A serve is struck close to the body, nearer the shoulder than the racket is long; a rally hit may come while
    // the player is still recovering from the last one. Wherever it happens, the strings must be where the hit was.
    const w = createWorld({ format: FORMATS.quick, seed: 11, firstServer: "A" });
    const ai = { A: createAi("A", "normal", 11), B: createAi("B", "normal", 12) };
    const anim = { A: createAnimator(build), B: createAnimator(build) };
    let hits = 0;
    let serves = 0;
    let worst = 0;
    for (let t = 0; t < 120 && w.phase !== "over"; t += DT) {
      const serving = w.phase === "serve";
      const events = stepWorld(w, { A: ai.A.update(w), B: ai.B.update(w) });
      for (const side of ["A", "B"] as const) {
        const pose = stepAnimator(anim[side], w.players[side], courtEnd(w, side), w, DT);
        for (const e of events) {
          if (e.type !== "hit" || e.side !== side) continue;
          hits += 1;
          if (serving) serves += 1;
          worst = Math.max(worst, dist(pose.racketHead, e.at));
        }
      }
    }
    expect(serves).toBeGreaterThan(3);
    expect(hits).toBeGreaterThan(20);
    expect(worst).toBeLessThan(0.05);
  });
});

describe("serving", () => {
  it.each(BUILDS)("holds the shuttle in the free hand until it is struck", (build) => {
    const w = createWorld({ format: FORMATS.quick, seed: 1, firstServer: "A" });
    const a = createAnimator(build);
    const b = createAnimator(build);
    let pose = stepAnimator(a, w.players.A, courtEnd(w, "A"), w, 0);
    for (let i = 0; i < 30; i += 1) {
      stepWorld(w, idle);
      pose = stepAnimator(a, w.players.A, courtEnd(w, "A"), w, DT);
    }
    expect(dist(pose.hand.L, w.shuttle.pos)).toBeLessThan(0.1);
    // The receiver's hand has no business near it.
    const other = stepAnimator(b, w.players.B, courtEnd(w, "B"), w, 0);
    expect(dist(other.hand.L, w.shuttle.pos)).toBeGreaterThan(2);

    stepWorld(w, { A: press("clear"), B: NO_INPUT });
    while (w.shuttle.state === "held") {
      pose = stepAnimator(a, w.players.A, courtEnd(w, "A"), w, DT);
      expect(dist(pose.hand.L, w.shuttle.pos)).toBeLessThan(0.1);
      stepWorld(w, idle);
    }
  });
});

describe("drawing between two steps of the match", () => {
  // The screen rarely shows a frame exactly on a step, so the picture is drawn a few milliseconds past the last one.
  const AHEAD = DT * 0.6;

  it("draws a running player where they will be, not where they were", () => {
    // Without this a 144 Hz screen shows the same position twice, then a jump: the run stutters.
    const w = rally();
    for (let i = 0; i < 40; i += 1) stepWorld(w, { A: move(1, 0), B: NO_INPUT });
    const p = w.players.A;
    expect(Math.abs(p.vel.x)).toBeGreaterThan(2);
    const on = stepAnimator(createAnimator(BUILDS[0]!), p, 1, w, 0);
    const past = stepAnimator(createAnimator(BUILDS[0]!), p, 1, w, 0, AHEAD);
    expect(past.pelvis.x - on.pelvis.x).toBeCloseTo(p.vel.x * AHEAD, 5);
    // The match itself is not touched.
    expect(on.pelvis.x).toBe(p.pos.x);
  });

  it.each(BUILDS)("still has the shuttle in the server's hand", (build) => {
    const w = createWorld({ format: FORMATS.quick, seed: 1, firstServer: "A" });
    const a = createAnimator(build);
    let pose = stepAnimator(a, w.players.A, courtEnd(w, "A"), w, 0, AHEAD);
    for (let i = 0; i < 30; i += 1) {
      stepWorld(w, idle);
      pose = stepAnimator(a, w.players.A, courtEnd(w, "A"), w, DT, AHEAD);
    }
    expect(dist(pose.hand.L, w.shuttle.pos)).toBeLessThan(0.1);
  });
});

describe("a smash", () => {
  /** Plays one smash by A from under the shuttle and returns the poses, with the time of each measured from contact. */
  function smash(build: Build): { at: number; pose: Pose; planted: boolean }[] {
    const w = rally();
    const land = w.flight!.landing;
    // Stood for a forehand: the shuttle comes down on the racket side, a little in front.
    const own = idealPoint({ x: 0, y: 0, z: 0 }, 1, "overhead", "fore");
    w.players.A.pos = { x: land.x - own.x, y: 0, z: land.z - own.z };
    const a = createAnimator(build);
    while (!swingWouldReach(w, "A", "smash")) {
      stepWorld(w, idle);
      stepAnimator(a, w.players.A, 1, w, DT);
    }
    stepWorld(w, { A: press("smash"), B: NO_INPUT });
    const hitAt = w.players.A.stroke!.hitAt;
    const frames: { at: number; pose: Pose; planted: boolean }[] = [];
    while (w.players.A.stroke && w.phase === "rally") {
      const pose = stepAnimator(a, w.players.A, 1, w, DT);
      frames.push({ at: w.time - hitAt, pose, planted: pose.footPlanted.L || pose.footPlanted.R });
      stepWorld(w, idle);
    }
    return frames;
  }

  it.each(BUILDS)("is played off the floor and comes down again", (build) => {
    const frames = smash(build);
    const contact = frames.reduce((best, f) => (Math.abs(f.at) < Math.abs(best.at) ? f : best));
    // Both feet are in the air when the racket meets the shuttle...
    expect(contact.planted).toBe(false);
    expect(Math.min(contact.pose.foot.L.y, contact.pose.foot.R.y)).toBeGreaterThan(0.05);
    // ...and back on the floor before the stroke is over.
    expect(frames[frames.length - 1]!.planted).toBe(true);
    expect(frames[0]!.planted).toBe(true);
  });

  it.each(BUILDS)("carries the racket on down across the body after the shuttle has gone", (build) => {
    // A racket that stopped dead at the shuttle and floated back to the ready position is what made the old swing
    // look like a pose being held.
    const frames = smash(build);
    const contact = frames.reduce((best, f) => (Math.abs(f.at) < Math.abs(best.at) ? f : best));
    const after = frames.filter((f) => f.at > 0);
    const lowest = after.reduce((best, f) => (f.pose.racketHead.y < best.pose.racketHead.y ? f : best));
    expect(lowest.pose.racketHead.y).toBeLessThan(contact.pose.shoulder.R.y - 0.3);
    // Lower than where it rests between strokes, and over on the other side of the body from the racket hand:
    // a racket that only went back to the ready position does neither.
    const rest = frames[frames.length - 1]!.pose;
    expect(lowest.pose.racketHead.y).toBeLessThan(rest.racketHead.y - 0.15);
    expect(rest.racketHead.x - rest.pelvis.x).toBeGreaterThan(0.1);
    expect(Math.min(...after.map((f) => f.pose.racketHead.x - f.pose.pelvis.x))).toBeLessThan(-0.1);
    // In front of the body, on the net side.
    expect(lowest.pose.racketHead.z).toBeLessThan(lowest.pose.pelvis.z - 0.2);
    // Without a jump from one frame to the next.
    for (let i = 1; i < frames.length; i += 1) expect(dist(frames[i]!.pose.racketHead, frames[i - 1]!.pose.racketHead)).toBeLessThan(0.45);
  });
});

describe("waiting for the shuttle", () => {
  /** How far the hips travel up and down over a second and a half of standing ready, and the widest breath. */
  function standing(still: boolean): { travel: number; breath: number } {
    const w = rally();
    const a = createAnimator(BUILDS[0]!);
    const heights: number[] = [];
    let breath = 0;
    for (let i = 0; i < 180; i += 1) {
      w.time += DT;
      const pose = stepAnimator(a, w.players.A, 1, w, DT, 0, still);
      heights.push(pose.pelvis.y);
      breath = Math.max(breath, Math.abs(pose.breath));
    }
    return { travel: Math.max(...heights) - Math.min(...heights), breath };
  }

  it("keeps a player light on the feet", () => {
    expect(standing(false).travel).toBeGreaterThan(0.008);
    expect(standing(false).breath).toBeGreaterThan(0.005);
  });

  it("holds the body still for someone who asked for less motion", () => {
    // The bounce and the breathing are decoration, and they never stop: they are what a person who has turned
    // motion down in their system would see all match.
    expect(standing(true).travel).toBeLessThan(0.0005);
    expect(standing(true).breath).toBe(0);
  });
});

describe("a whole rally", () => {
  it.each(BUILDS)("keeps every bone its length and every joint above the floor", (build) => {
    // Two AIs play; whatever they get into, the body must stay a body.
    const w = createWorld({ format: FORMATS.quick, seed: 7, firstServer: "A" });
    const ai = { A: createAi("A", "normal", 7), B: createAi("B", "normal", 8) };
    const anim = { A: createAnimator(build), B: createAnimator(build) };
    let hits = 0;
    for (let t = 0; t < 40 && w.phase !== "over"; t += DT) {
      for (const e of stepWorld(w, { A: ai.A.update(w), B: ai.B.update(w) })) {
        if (e.type === "hit") hits += 1;
        if (e.type === "point") for (const side of ["A", "B"] as const) setMood(anim[side], e.to === side ? "won" : "lost", w.time);
      }
      if (w.phase === "serve") for (const side of ["A", "B"] as const) setMood(anim[side], "play", w.time);
      for (const side of ["A", "B"] as const) {
        const end = courtEnd(w, side);
        const pose = stepAnimator(anim[side], w.players[side], end, w, DT);
        for (const p of every(pose)) {
          expect(Number.isFinite(p.x + p.y + p.z)).toBe(true);
          expect(p.y).toBeGreaterThan(-0.001);
        }
        for (const [name, got, want] of bones(pose, build)) expect(Math.abs(got - want), name).toBeLessThan(0.002);
        // The hips stay up off the floor, except in a dive, which is the one time a player is meant to be down.
        expect(pose.pelvis.y).toBeGreaterThan(w.players[side].stroke?.dive ? 0.22 : 0.3);
        // Knees point at the net side, never backwards.
        for (const f of ["L", "R"] as const) {
          const mid = (pose.hip[f].z + pose.foot[f].z) / 2;
          expect((pose.knee[f].z - mid) * -end, `knee ${f}`).toBeGreaterThan(-0.02);
        }
        // The body stays on its own half.
        expect(pose.pelvis.z * end).toBeGreaterThan(0);
      }
    }
    expect(hits).toBeGreaterThan(10);
    // A whole match between two computer players, drawn at every step: seconds, and more on a busy machine.
  }, 20_000);
});
