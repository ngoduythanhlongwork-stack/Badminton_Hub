import { describe, expect, it } from "vitest";
import { AI, createAi, type Difficulty } from "../src/sim/ai";
import { FORMATS } from "../src/sim/rules";
import { createWorld, stepWorld } from "../src/sim/world";

/** A few quick matches between two computer players: who won, and how often A swung at nothing. */
function play(a: Difficulty, b: Difficulty, seeds: number[]) {
  let wins = 0;
  let hits = 0;
  let misses = 0;
  const points = { A: 0, B: 0 };
  for (const seed of seeds) {
    const w = createWorld({ format: FORMATS.quick, seed, firstServer: seed % 2 ? "A" : "B" });
    const ai = { A: createAi("A", a, seed * 7 + 1), B: createAi("B", b, seed * 13 + 2) };
    while (w.phase !== "over" && w.time < 900) {
      for (const e of stepWorld(w, { A: ai.A.update(w), B: ai.B.update(w) })) {
        if (e.type === "hit" && e.side === "A") hits += 1;
        if (e.type === "miss" && e.side === "A") misses += 1;
        if (e.type === "point") points[e.to] += 1;
        if (e.type === "matchOver" && e.winner === "A") wins += 1;
      }
    }
  }
  return { wins, points, whiffs: misses / Math.max(1, hits + misses) };
}

describe("the two levels of the computer player", () => {
  // The slow part: five matches, played once for all the checks below.
  const easy = play("easy", "normal", [1, 2, 3, 4, 5]);

  it("easy gets its racket on the shuttle: it is not beaten by swinging at air", () => {
    // In the second blind play test it missed 5 to 16 swings a game, more than one in four, and lost 11–0.
    expect(easy.whiffs).toBeLessThan(0.18);
  });

  it("easy is still the weaker one by a distance: it takes points off normal, and all but never wins", () => {
    // Over other matches than these five it has won one in five; it is the points that say how far apart they are.
    expect(easy.wins).toBeLessThanOrEqual(1);
    expect(easy.points.A).toBeGreaterThan(easy.points.B * 0.2);
    expect(easy.points.A).toBeLessThan(easy.points.B * 0.65);
  });

  it("easy is slower, reads worse, times worse and chooses worse than normal", () => {
    expect(AI.easy.reaction).toBeGreaterThan(AI.normal.reaction);
    expect(AI.easy.readError).toBeGreaterThan(AI.normal.readError);
    expect(AI.easy.timingError).toBeGreaterThan(AI.normal.timingError);
    expect(AI.easy.aimError).toBeGreaterThan(AI.normal.aimError * 2);
    expect(AI.easy.blunder).toBeGreaterThan(AI.normal.blunder * 2);
    expect(AI.easy.hustle).toBeLessThan(AI.normal.hustle);
  });
}, 60_000);
