import { describe, expect, it } from "vitest";
import { createAi, type Difficulty } from "../src/sim/ai";
import { predictFlight } from "../src/sim/ballistics";
import { MOVE } from "../src/sim/player";
import { FORMATS, gameWon, type MatchFormat } from "../src/sim/rules";
import { courtEnd, createWorld, stepWorld, type WorldEvent } from "../src/sim/world";

interface Summary {
  winner: "A" | "B" | null;
  seconds: number;
  longestRally: number;
  rallies: number[];
  topSpeed: number;
  crossedNet: boolean;
  grades: Record<string, number>;
  reasons: Record<string, number>;
  events: WorldEvent[];
  world: ReturnType<typeof createWorld>;
}

function playMatch(format: MatchFormat, a: Difficulty, b: Difficulty, seed: number, limit = 1500): Summary {
  const w = createWorld({ format, seed, firstServer: seed % 2 ? "A" : "B" });
  const ais = { A: createAi("A", a, seed * 31 + 1), B: createAi("B", b, seed * 57 + 2) };
  const out: Summary = { winner: null, seconds: 0, longestRally: 0, rallies: [], topSpeed: 0, crossedNet: false, grades: {}, reasons: {}, events: [], world: w };
  while (w.phase !== "over" && w.time < limit) {
    const events = stepWorld(w, { A: ais.A.update(w), B: ais.B.update(w) });
    for (const e of events) {
      out.events.push(e);
      if (e.type === "hit") out.grades[e.grade] = (out.grades[e.grade] ?? 0) + 1;
      if (e.type === "miss") out.grades.miss = (out.grades.miss ?? 0) + 1;
      if (e.type === "point") {
        out.reasons[e.reason] = (out.reasons[e.reason] ?? 0) + 1;
        out.rallies.push(w.rallyHits);
        out.longestRally = Math.max(out.longestRally, w.rallyHits);
      }
    }
    for (const side of ["A", "B"] as const) {
      const p = w.players[side];
      // On their feet, that is: a dive is thrown faster than anybody runs.
      if (!(p.stroke?.dive && !p.stroke.resolved)) out.topSpeed = Math.max(out.topSpeed, Math.hypot(p.vel.x, p.vel.z));
      if (p.pos.z * courtEnd(w, side) <= 0) out.crossedNet = true;
    }
  }
  out.winner = w.score.winner;
  out.seconds = w.time;
  return out;
}

describe("a whole match between two AIs", () => {
  it("finishes a quick match with a legal score and real rallies", () => {
    const m = playMatch(FORMATS.quick, "normal", "normal", 1);
    expect(m.winner).not.toBeNull();
    expect(m.seconds).toBeLessThan(900);
    const last = m.world.score.history[0]!;
    const [hi, lo] = last.A > last.B ? [last.A, last.B] : [last.B, last.A];
    expect(gameWon(hi, lo, FORMATS.quick)).toBe(true);
    expect(gameWon(hi - 1, lo, FORMATS.quick)).toBe(false);
    expect(m.longestRally).toBeGreaterThanOrEqual(4);
    expect(m.topSpeed).toBeLessThanOrEqual(MOVE.maxSpeed + 1e-9);
    expect(m.crossedNet).toBe(false);
  });

  it("finishes a full match: two games won, ends changed", () => {
    const m = playMatch(FORMATS.full, "normal", "normal", 2, 4000);
    expect(m.winner).not.toBeNull();
    expect(m.world.score.games[m.winner!]).toBe(2);
    expect(m.world.score.history.length).toBeGreaterThanOrEqual(2);
    expect(m.events.filter((e) => e.type === "gameOver").length).toBe(m.world.score.history.length);
    expect(m.crossedNet).toBe(false);
    // Ends change before every game after the first, so the second and any later even game is played swapped.
    const games = m.world.score.history.length;
    expect(m.world.ends).toEqual(games % 2 === 0 ? { A: -1, B: 1 } : { A: 1, B: -1 });
    expect(Math.sign(m.world.players.A.pos.z)).toBe(m.world.ends.A);
    expect(Math.sign(m.world.players.B.pos.z)).toBe(m.world.ends.B);
  });

  it("the AI places its serves: the direction it picks is still held when the racket comes through", () => {
    // The world reads the aim at contact. An AI that lets go of the stick after pressing serves to one spot for ever.
    const aims = new Set<number>();
    const landings: number[] = [];
    for (let seed = 1; seed <= 12; seed += 1) {
      const w = createWorld({ format: FORMATS.quick, seed, firstServer: "B" });
      const ai = createAi("B", "normal", seed);
      for (let i = 0; i < 600; i += 1) {
        const events = stepWorld(w, { A: { right: 0, forward: 0, action: null }, B: ai.update(w) });
        if (events.some((e) => e.type === "hit")) break;
      }
      aims.add(w.players.B.stroke!.aim.right);
      landings.push(w.flight!.landing.x);
    }
    expect([...aims].sort()).toEqual([-1, 0, 1]);
    expect(Math.max(...landings) - Math.min(...landings)).toBeGreaterThan(0.8);
  });

  it("the AI leaves a serve that is going to fall short of the service line", () => {
    // Short of the line is a fault even though it is inside the singles court; returning it gives the point away.
    const w = createWorld({ format: FORMATS.quick, seed: 4, firstServer: "A" });
    const ai = createAi("B", "normal", 4);
    const quiet = { right: 0, forward: 0, action: null };
    stepWorld(w, { A: { ...quiet, action: "drop" }, B: ai.update(w) });
    let landing: number | null = null;
    for (let i = 0; i < 900 && w.phase !== "point"; i += 1) {
      const events = stepWorld(w, { A: quiet, B: ai.update(w) });
      if (events.some((e) => e.type === "hit" && e.side === "A")) {
        // Lob it gently instead, to come down over the net but a metre short of the line.
        const from = w.shuttle.pos;
        for (let speed = 9; speed > 4 && landing === null; speed -= 0.1) {
          const vel = { x: 0, y: speed * 0.8, z: -speed * 0.6 };
          const flight = predictFlight(from, vel);
          if (flight.landing.z < -0.7 && flight.landing.z > -1.5 && !flight.path.some((p) => Math.abs(p.z) < 0.05 && p.y < 1.7)) {
            w.shuttle.vel = vel;
            w.flight = flight;
            w.flightStart = w.time;
            landing = flight.landing.z;
          }
        }
      }
      if (events.some((e) => e.type === "swing" && e.side === "B")) throw new Error("the AI swung at a fault");
    }
    expect(landing).not.toBeNull();
    expect(w.shuttle.pos.z).toBeCloseTo(landing!, 1);
    expect(w.score.points).toEqual({ A: 0, B: 1 });
  });

  it("changes ends at the next serve, not while the point is still being shown", () => {
    const w = createWorld({ format: FORMATS.full, seed: 1, firstServer: "A" });
    w.score = { ...w.score, points: { A: 20, B: 0 } };
    stepWorld(w, { A: { right: 0, forward: 0, action: "clear" }, B: { right: 0, forward: 0, action: null } });
    const idle = { A: { right: 0, forward: 0, action: null }, B: { right: 0, forward: 0, action: null } };
    const phase = (): string => w.phase;
    while (phase() !== "point") stepWorld(w, idle);
    expect(w.score.endsSwapped).toBe(true);
    expect(courtEnd(w, "A")).toBe(1);
    expect(w.players.A.pos.z).toBeGreaterThan(0);
    while (phase() !== "serve") stepWorld(w, idle);
    expect(courtEnd(w, "A")).toBe(-1);
    expect(w.players.A.pos.z).toBeLessThan(0);
    expect(w.players.B.pos.z).toBeGreaterThan(0);
  });

  it("is decided by play, not only by serve errors: most points end with the shuttle in court", () => {
    const m = playMatch(FORMATS.quick, "normal", "normal", 3);
    const total = Object.values(m.reasons).reduce((a, b) => a + b, 0);
    expect((m.reasons.in ?? 0) / total).toBeGreaterThan(0.5);
    expect(m.reasons.serviceFault ?? 0).toBeLessThanOrEqual(2);
  });

  it("makes the normal AI clearly stronger than the easy one", () => {
    let wins = 0;
    for (let seed = 1; seed <= 6; seed += 1) {
      if (playMatch(FORMATS.quick, "normal", "easy", seed).winner === "A") wins += 1;
    }
    expect(wins).toBeGreaterThanOrEqual(5);
  });

  it("replays identically from the same seed", () => {
    const a = playMatch(FORMATS.quick, "normal", "easy", 9);
    const b = playMatch(FORMATS.quick, "normal", "easy", 9);
    expect(a.world.score).toEqual(b.world.score);
    expect(a.seconds).toBe(b.seconds);
  });
});

describe("what the AI is allowed to know", () => {
  it("does not react to a shot until its reaction time has passed", () => {
    // Two worlds that differ only in where the serve is aimed. Until the reaction time is up the
    // receiver must behave identically in both: it has not read the shot yet.
    const inputs = [1, -1].map((dir) => {
      const w = createWorld({ format: FORMATS.quick, seed: 4, firstServer: "A" });
      const ai = createAi("B", "normal", 5);
      const seen: string[] = [];
      let hitAt = -1;
      let action: "clear" | null = "clear";
      for (let i = 0; i < 200; i += 1) {
        const b = ai.update(w);
        if (hitAt >= 0 && w.time - hitAt < 0.2) seen.push(JSON.stringify(b));
        const events = stepWorld(w, { A: { right: dir, forward: 0, action }, B: b });
        action = null;
        if (hitAt < 0 && events.some((e) => e.type === "hit")) hitAt = w.time;
      }
      return seen;
    });
    expect(inputs[0]!.length).toBeGreaterThan(10);
    expect(inputs[0]).toEqual(inputs[1]);
  });
});
