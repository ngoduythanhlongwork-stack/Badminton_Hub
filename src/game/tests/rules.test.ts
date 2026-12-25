import { describe, expect, it } from "vitest";
import type { Side } from "../src/sim/court";
import { awardPoint, FORMATS, gameWon, newScore, serviceCourt, type Score } from "../src/sim/rules";

const play = (s: Score, rallies: string) => {
  let last = { score: s, gameOver: false, matchOver: false };
  for (const c of rallies) last = awardPoint(last.score, c as Side);
  return last;
};

describe("rally-point scoring", () => {
  it("ends a quick game at 11 with a lead of two, or at the cap of 15", () => {
    expect(gameWon(11, 9, FORMATS.quick)).toBe(true);
    expect(gameWon(11, 10, FORMATS.quick)).toBe(false);
    expect(gameWon(12, 10, FORMATS.quick)).toBe(true);
    expect(gameWon(14, 13, FORMATS.quick)).toBe(false);
    expect(gameWon(15, 14, FORMATS.quick)).toBe(true);
  });

  it("ends a full game at 21 with a lead of two, or at the cap of 30", () => {
    expect(gameWon(21, 19, FORMATS.full)).toBe(true);
    expect(gameWon(21, 20, FORMATS.full)).toBe(false);
    expect(gameWon(22, 20, FORMATS.full)).toBe(true);
    expect(gameWon(29, 28, FORMATS.full)).toBe(false);
    expect(gameWon(30, 29, FORMATS.full)).toBe(true);
  });

  it("gives the point and the next serve to whoever wins the rally", () => {
    const { score } = play(newScore(FORMATS.quick, "A"), "B");
    expect(score.points).toEqual({ A: 0, B: 1 });
    expect(score.server).toBe("B");
  });

  it("serves from the right court on an even score and the left on an odd one", () => {
    const s0 = newScore(FORMATS.quick, "A");
    expect(serviceCourt(s0)).toBe("right");
    expect(serviceCourt(play(s0, "A").score)).toBe("left");
    expect(serviceCourt(play(s0, "AA").score)).toBe("right");
    // B has 1 point and the serve; A's 2 points do not matter.
    expect(serviceCourt(play(s0, "AAB").score)).toBe("left");
  });

  it("finishes a quick match after one game", () => {
    const r = play(newScore(FORMATS.quick, "A"), "A".repeat(11));
    expect(r.matchOver).toBe(true);
    expect(r.score.winner).toBe("A");
    expect(r.score.history).toEqual([{ A: 11, B: 0 }]);
  });

  it("needs two games in a full match, changing ends after each game", () => {
    const g1 = play(newScore(FORMATS.full, "A"), "B".repeat(21));
    expect(g1.gameOver).toBe(true);
    expect(g1.matchOver).toBe(false);
    expect(g1.score.points).toEqual({ A: 0, B: 0 });
    expect(g1.score.gameNumber).toBe(2);
    expect(g1.score.endsSwapped).toBe(true);
    expect(g1.score.server).toBe("B");

    const g2 = play(g1.score, "A".repeat(21));
    expect(g2.matchOver).toBe(false);
    expect(g2.score.endsSwapped).toBe(false);
    expect(g2.score.games).toEqual({ A: 1, B: 1 });

    const g3 = play(g2.score, "A".repeat(21));
    expect(g3.matchOver).toBe(true);
    expect(g3.score.winner).toBe("A");
    expect(g3.score.history).toHaveLength(3);
  });

  it("does not score after the match is over, and never changes the score it was given", () => {
    const s0 = newScore(FORMATS.quick, "A");
    const done = play(s0, "A".repeat(11)).score;
    expect(awardPoint(done, "B").score).toBe(done);
    expect(s0.points).toEqual({ A: 0, B: 0 });
  });
});
