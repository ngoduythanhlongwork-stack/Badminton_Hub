import { describe, expect, it } from "vitest";
import { reactionTo } from "../src/sim/reaction";
import { FORMATS } from "../src/sim/rules";
import { createWorld, type PointReason, type World } from "../src/sim/world";

/** A match stopped just after a point, as the people on the benches see it. */
function after(set: { hits?: number; a?: number; b?: number; shot?: World["lastShot"]; over?: "game" | "match" } = {}): World {
  const w = createWorld({ format: FORMATS.full, seed: 3, firstServer: "A" });
  w.rallyHits = set.hits ?? 4;
  w.lastShot = set.shot ?? "clear";
  w.score.points = { A: set.a ?? 3, B: set.b ?? 2 };
  if (set.over) {
    w.score.history = [{ A: 21, B: 15 }];
    w.score.points = { A: 0, B: 0 };
    if (set.over === "match") w.score.winner = "A";
  }
  return w;
}
const point = (reason: PointReason = "in") => ({ to: "A" as const, reason });

describe("how the benches take a point", () => {
  it("cheers for whoever won it, on every point", () => {
    for (const reason of ["in", "out", "net", "serviceFault"] as const) {
      const r = reactionTo(after(), point(reason));
      expect(r.to).toBe("A");
      // Every point is heard: the owner asked for a reaction each time, not only after long rallies.
      expect(r.heat).toBeGreaterThan(0.1);
      expect(r.heat).toBeLessThanOrEqual(1);
    }
  });

  it("tells a winning shot from a mistake", () => {
    expect(reactionTo(after(), point("in")).kind).toBe("winner");
    for (const reason of ["out", "net", "serviceFault"] as const) expect(reactionTo(after(), point(reason)).kind).toBe("error");
  });

  it("is louder after a long rally than after a short one", () => {
    const short = reactionTo(after({ hits: 2 }), point()).heat;
    const long = reactionTo(after({ hits: 14 }), point()).heat;
    expect(long).toBeGreaterThan(short + 0.25);
  });

  it("is louder for a smash that lands than for a shot hit out", () => {
    const smash = reactionTo(after({ shot: "smash" }), point("in")).heat;
    const out = reactionTo(after({ shot: "smash" }), point("out")).heat;
    expect(smash).toBeGreaterThan(out);
  });

  it("is quietest for a serve that misses its court", () => {
    const fault = reactionTo(after({ hits: 1 }), point("serviceFault")).heat;
    expect(fault).toBeLessThan(reactionTo(after({ hits: 2 }), point("out")).heat);
  });

  it("rises when the game is close and nearly over", () => {
    const early = reactionTo(after({ a: 4, b: 3 }), point()).heat;
    const late = reactionTo(after({ a: 20, b: 19 }), point()).heat;
    expect(late).toBeGreaterThan(early);
  });

  it("is at its loudest for the point that ends the match, and nearly so for one that ends a game", () => {
    const match = reactionTo(after({ hits: 2, over: "match" }), point());
    expect(match.final).toBe(true);
    expect(match.heat).toBe(1);
    const game = reactionTo(after({ hits: 2, over: "game" }), point());
    expect(game.final).toBe(false);
    expect(game.heat).toBeGreaterThanOrEqual(0.85);
  });
});
