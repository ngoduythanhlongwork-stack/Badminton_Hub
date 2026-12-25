import { describe, expect, it } from "vitest";
import { createGait, stepGait } from "../src/render/character/gait";
import { LOOKS } from "../src/render/character/looks";
import { createAnimator, setMood, stepAnimator, type Build, type Pose } from "../src/render/character/pose";
import { createAi } from "../src/sim/ai";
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
    for (let t = 0; t < 60 && w.phase !== "over"; t += DT) {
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
  });
});
