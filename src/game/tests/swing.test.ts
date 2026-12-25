import { describe, expect, it } from "vitest";
import { idealPoint, REACH } from "../src/sim/contact";
import { NO_INPUT, type Action, type PlayerInput } from "../src/sim/player";
import { FORMATS } from "../src/sim/rules";
import { DT } from "../src/sim/shuttle";
import { racketHeadAt, restPoint, strokeProgress } from "../src/sim/swing";
import { dist } from "../src/sim/vec";
import { createWorld, stepWorld, swingWouldReach, type World, type WorldEvent } from "../src/sim/world";

const press = (action: Action): PlayerInput => ({ right: 0, forward: 0, action });
const idle = { A: NO_INPUT, B: NO_INPUT };

/** B serves high and A, stood where it comes down, answers with `action` as soon as a swing would reach. */
function rallyStroke(action: Action, offset = 0) {
  const w = createWorld({ format: FORMATS.quick, seed: 3, firstServer: "B" });
  stepWorld(w, { A: NO_INPUT, B: press("clear") });
  while (w.phase === "serve") stepWorld(w, idle);
  const land = w.flight!.landing;
  w.players.A.pos = { x: land.x + offset, y: 0, z: land.z };
  if (offset === 0) while (!swingWouldReach(w, "A", action)) stepWorld(w, idle);
  else for (let t = 0; t < 1.2; t += DT) stepWorld(w, idle);
  stepWorld(w, { A: press(action), B: NO_INPUT });
  return w;
}

/** Steps to the end of A's stroke, sampling the racket head every step. */
function follow(w: World) {
  const samples: { t: number; head: ReturnType<typeof racketHeadAt> }[] = [];
  const events: WorldEvent[] = [];
  while (w.players.A.stroke) {
    samples.push({ t: w.time, head: racketHeadAt(w.players.A, 1, w.time) });
    events.push(...stepWorld(w, idle));
  }
  return { samples, events };
}

describe("the racket's path", () => {
  it.each(["clear", "drop", "smash", "drive"] as const)("is at the shuttle at the moment a %s is judged", (action) => {
    // The drawn racket follows this path. If it were anywhere else at contact, hits would look like misses.
    const w = rallyStroke(action);
    const stroke = w.players.A.stroke!;
    const { events } = follow(w);
    const hit = events.find((e) => e.type === "hit" && e.side === "A");
    expect(hit).toBeDefined();
    if (hit?.type !== "hit") return;
    const at = racketHeadAt({ ...w.players.A, stroke }, 1, stroke.hitAt);
    expect(dist(at, hit.at)).toBeLessThan(0.05);
  });

  it("is at the shuttle when a serve is struck", () => {
    const w = createWorld({ format: FORMATS.quick, seed: 1, firstServer: "A" });
    const events = stepWorld(w, { A: press("clear"), B: NO_INPUT });
    const stroke = w.players.A.stroke!;
    while (!events.some((e) => e.type === "hit")) events.push(...stepWorld(w, idle));
    const hit = events.find((e) => e.type === "hit");
    if (hit?.type !== "hit") throw new Error("no serve");
    expect(dist(racketHeadAt(w.players.A, 1, stroke.hitAt), hit.at)).toBeLessThan(0.05);
  });

  it("never jumps: a swing is one continuous sweep from rest and back", () => {
    for (const action of ["clear", "drop", "smash", "drive"] as const) {
      const w = rallyStroke(action);
      const { samples } = follow(w);
      expect(dist(samples[0]!.head, restPoint(w.players.A, 1))).toBeLessThan(0.3);
      // 0.4 m a step is 48 m/s, about as fast as a real racket head moves. A jump would be a metre or more.
      for (let i = 1; i < samples.length; i += 1) expect(dist(samples[i]!.head, samples[i - 1]!.head)).toBeLessThan(0.4);
      // The last step of the swing leaves the racket where a resting player holds it, so nothing snaps when it ends.
      expect(dist(samples[samples.length - 1]!.head, restPoint(w.players.A, 1))).toBeLessThan(0.4);
      expect(dist(samples[samples.length - 1]!.head, racketHeadAt(w.players.A, 1, w.time))).toBeLessThan(0.4);
    }
  });

  it("stays within arm's reach on a miss, instead of stretching to a shuttle metres away", () => {
    const w = rallyStroke("clear", 3);
    const stroke = w.players.A.stroke!;
    const { samples, events } = follow(w);
    expect(events.some((e) => e.type === "miss" && e.side === "A")).toBe(true);
    const ideal = idealPoint(w.players.A.pos, 1, stroke.family, stroke.hand);
    const atContact = racketHeadAt({ ...w.players.A, stroke }, 1, stroke.hitAt);
    expect(dist(atContact, ideal)).toBeLessThanOrEqual(REACH[stroke.family] + 1e-6);
    for (const s of samples) expect(dist(s.head, w.players.A.pos)).toBeLessThan(3.2);
  });

  it("reports the wind-up and the recovery as two runs from 0 to 1", () => {
    const w = rallyStroke("smash");
    const s = w.players.A.stroke!;
    expect(strokeProgress(s, s.startedAt)).toEqual({ windup: 0, recover: 0 });
    expect(strokeProgress(s, s.hitAt).windup).toBe(1);
    expect(strokeProgress(s, (s.startedAt + s.hitAt) / 2).windup).toBeCloseTo(0.5, 5);
    expect(strokeProgress(s, s.endsAt + 1).recover).toBe(1);
  });
});
