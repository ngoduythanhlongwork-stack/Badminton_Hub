import { describe, expect, it } from "vitest";
import { familyFor, handFor, idealPoint, judgeContact, REACH, resolveShot, shotTarget } from "../src/sim/contact";
import { COURT, inServiceCourt, inSinglesCourt } from "../src/sim/court";
import { makeRng } from "../src/sim/rng";
import type { Action } from "../src/sim/player";
import { v3 } from "../src/sim/vec";

const feet = v3(0, 0, 4);
const ideal = idealPoint(feet, 1, "overhead", "fore");
/** A shuttle falling at 4 m/s through the ideal point at time 10. */
const falling = (t: number) => v3(ideal.x, ideal.y - 4 * (t - 10), ideal.z);
const judge = (hitAt: number) => judgeContact(ideal, REACH.overhead, falling(hitAt), hitAt, falling);

describe("racket contact", () => {
  it("is perfect when the racket comes through as the shuttle passes the ideal point", () => {
    expect(judge(10).grade).toBe("perfect");
    expect(judge(10.04).grade).toBe("perfect");
  });

  it("is only good a little late or early, and names which side a bad one was on", () => {
    expect(judge(10.09).grade).toBe("good");
    expect(judge(9.91).grade).toBe("good");
    expect(judge(10.2).grade).toBe("late");
    expect(judge(9.86).grade).toBe("early");
    expect(judge(10.2).timingError).toBeCloseTo(0.2, 2);
  });

  it("misses when the shuttle is out of reach, however good the timing", () => {
    expect(judge(10.4).grade).toBe("miss");
    const wide = (t: number) => v3(ideal.x + 2, ideal.y - 4 * (t - 10), ideal.z);
    expect(judgeContact(ideal, REACH.overhead, wide(10), 10, wide).grade).toBe("miss");
  });

  it("cannot be perfect from a bad position: the shuttle never comes close enough", () => {
    const off = (t: number) => v3(ideal.x + 0.5, ideal.y - 4 * (t - 10), ideal.z);
    expect(judgeContact(ideal, REACH.overhead, off(10), 10, off).grade).toBe("good");
  });

  it("does not reach above standing height", () => {
    const high = (t: number) => v3(ideal.x, 3.2 - 0.1 * (t - 10), ideal.z);
    expect(judgeContact(ideal, REACH.overhead, high(10), 10, high).grade).toBe("miss");
  });

  it("picks the stroke from the height and side of the shuttle", () => {
    expect(familyFor(2.4)).toBe("overhead");
    expect(familyFor(1.3)).toBe("side");
    expect(familyFor(0.5)).toBe("under");
    expect(handFor(feet, 1, v3(0.5, 1, 4))).toBe("fore");
    expect(handFor(feet, 1, v3(-0.5, 1, 4))).toBe("back");
    // From the far end the player faces the other way, so their racket side is -x.
    expect(handFor(v3(0, 0, -4), -1, v3(-0.5, 1, -4))).toBe("fore");
  });
});

describe("which shot a button gives", () => {
  it.each([
    ["clear", 2.4, 5, "clear"],
    ["clear", 0.6, 2, "lift"],
    ["drop", 2.4, 5, "drop"],
    ["drop", 0.8, 1.5, "net"],
    ["drop", 0.8, 4, "drop"],
    ["smash", 2.5, 4, "smash"],
    ["smash", 1.5, 4, "drive"],
    // A smash cannot be played downwards from below the tape, but it is still a hard flat hit, never a lob.
    ["smash", 0.6, 4, "drive"],
    ["drive", 1.3, 3, "drive"],
    ["drive", 0.5, 3, "drive"],
    ["drive", 0.3, 1.2, "drive"],
  ] as const)("%s at %s m high, %s m from the net → %s", (action, height, toNet, shot) => {
    expect(resolveShot(action, height, toNet)).toBe(shot);
  });
});

describe("a button never gives another button's kind of shot", () => {
  const heights = [0.2, 0.5, 0.9, 1.3, 1.7, 2.1, 2.6, 3.0];
  const depths = [0.6, 1.5, 3, 5, 6.6];
  const each = (action: Action) => heights.flatMap((h) => depths.map((d) => resolveShot(action, h, d)));

  it("only the clear button lobs", () => {
    expect(new Set(each("clear"))).toEqual(new Set(["clear", "lift"]));
    for (const action of ["drop", "drive", "smash"] as const) {
      expect(each(action)).not.toContain("lift");
      expect(each(action)).not.toContain("clear");
    }
  });

  it("only the drop button plays the two soft shots", () => {
    expect(new Set(each("drop"))).toEqual(new Set(["drop", "net"]));
    expect(new Set(each("drive"))).toEqual(new Set(["drive"]));
    expect(new Set(each("smash"))).toEqual(new Set(["smash", "drive"]));
  });
});

describe("where a shot is aimed", () => {
  const contact = v3(0.4, 2.4, 5);

  describe("a drive", () => {
    const aimed = (at: ReturnType<typeof v3>, aim = { right: 0, forward: 0 }) => shotTarget("drive", 1, at, aim, "perfect", () => 0.5);
    const depth = (at: ReturnType<typeof v3>, aim?: { right: number; forward: number }) => -aimed(at, aim).z;

    it("goes deep from the front and the middle of the court", () => {
      for (const at of [v3(0, 1.4, 1.2), v3(0, 0.3, 3), v3(0, 0.6, 5)]) expect(depth(at)).toBeGreaterThan(5.4);
    });

    it("dug out from under the tape near the net is pushed to mid-court, and from right under the net only just over it", () => {
      expect(depth(v3(0, 0.3, 1.2))).toBeLessThan(3.6);
      expect(depth(v3(0, 0.3, 1.2))).toBeGreaterThan(2.4);
      expect(depth(v3(0, 0.3, 0.4))).toBeLessThan(1.6);
      expect(depth(v3(0, 0.3, 0.4))).toBeGreaterThan(0.9);
      // It has to go nearly straight up: holding forward cannot make a deep shot of it.
      expect(depth(v3(0, 0.3, 0.4), { right: 0, forward: 1 })).toBeCloseTo(depth(v3(0, 0.3, 0.4)), 5);
    });

    it("from the back of the court comes down shorter, however it is aimed: no further than a flat shot carries", () => {
      expect(depth(v3(0, 1.6, 7.5))).toBeLessThan(3.5);
      expect(depth(v3(0, 1.6, 7.5))).toBeGreaterThan(3);
      // A mistimed one scatters, but not past what a flat shot carries.
      const rng = makeRng(5);
      for (let i = 0; i < 200; i += 1) {
        const from = v3(-2, 0.3, 7.9);
        const to = shotTarget("drive", 1, from, { right: 1, forward: 1 }, "late", rng);
        expect(Math.hypot(to.x - from.x, to.z - from.z)).toBeLessThanOrEqual(10.8 + 1e-6);
      }
      for (const aim of [{ right: -1, forward: 1 }, { right: 1, forward: 1 }, { right: 0, forward: 1 }]) {
        const from = v3(2.4, 1.6, 7.5);
        const to = aimed(from, aim);
        expect(Math.hypot(to.x - from.x, to.z - from.z)).toBeLessThanOrEqual(10.8 + 1e-6);
        expect(-to.z).toBeGreaterThan(1.5);
      }
    });
  });

  it("goes to the side that is held, inside the singles lines", () => {
    const rng = makeRng(1);
    const right = shotTarget("clear", 1, contact, { right: 1, forward: 0 }, "perfect", rng);
    const left = shotTarget("clear", 1, contact, { right: -1, forward: 0 }, "perfect", rng);
    expect(right.x).toBeGreaterThan(1.5);
    expect(left.x).toBeLessThan(-1.5);
    expect(right.z).toBeLessThan(0);
    // From the far end "right" is the other way round on the court.
    expect(shotTarget("clear", -1, v3(0, 2.4, -5), { right: 1, forward: 0 }, "perfect", rng).x).toBeLessThan(-1.5);
  });

  it("goes deeper when forward is held and shorter when back is held", () => {
    const deep = shotTarget("smash", 1, contact, { right: 0, forward: 1 }, "perfect", makeRng(2));
    const short = shotTarget("smash", 1, contact, { right: 0, forward: -1 }, "perfect", makeRng(2));
    expect(-deep.z).toBeGreaterThan(-short.z + 1.5);
  });

  it("keeps perfect shots in court at every aim, for every seed tried", () => {
    for (let seed = 1; seed <= 200; seed += 1) {
      const rng = makeRng(seed);
      for (const right of [-1, 0, 1]) {
        for (const forward of [-1, 0, 1]) {
          const t = shotTarget("clear", 1, contact, { right, forward }, "perfect", rng);
          expect(inSinglesCourt(t.x, t.z, -1)).toBe(true);
        }
      }
    }
  });

  it("scatters a mistimed shot much more widely than a perfect one", () => {
    const spread = (grade: "perfect" | "late") => {
      const rng = makeRng(7);
      let sum = 0;
      for (let i = 0; i < 300; i += 1) sum += Math.abs(shotTarget("drive", 1, contact, { right: 1, forward: 0 }, grade, rng).x - 2.19);
      return sum / 300;
    };
    expect(spread("late")).toBeGreaterThan(spread("perfect") * 4);
  });

  it("keeps a shot graded Tốt inside the lines nearly every time, however it is aimed", () => {
    // "Tốt" on screen and the shuttle out is the game contradicting itself. A few in a hundred is bad luck; one in ten is a bug.
    const rng = makeRng(11);
    for (const shot of ["clear", "drive", "smash", "drop", "lift"] as const) {
      for (const aim of [{ right: 1, forward: 1 }, { right: 0, forward: 1 }, { right: -1, forward: 0 }, { right: 1, forward: -1 }]) {
        let out = 0;
        for (let i = 0; i < 2000; i += 1) {
          const t = shotTarget(shot, 1, v3(0.5, 2, 4), aim, "good", rng);
          if (!inSinglesCourt(t.x, t.z, -1)) out += 1;
        }
        expect(out / 2000, `${shot} ${JSON.stringify(aim)}`).toBeLessThan(0.035);
      }
    }
  });

  it("keeps a serve in the service court whichever way the stick is held", () => {
    // The match serves with grade "good", and a nervous thumb may be pulling back or pushing forward.
    const rng = makeRng(5);
    for (const shot of ["serveHigh", "serveShort"] as const) {
      for (const forward of [-1, 0, 1]) {
        for (const right of [-1, 0, 1]) {
          let faults = 0;
          for (let i = 0; i < 1000; i += 1) {
            const t = shotTarget(shot, 1, v3(0.7, 1.1, 2.9), { right, forward }, "good", rng, "right");
            if (!inServiceCourt(t.x, t.z, -1, "right")) faults += 1;
          }
          expect(faults / 1000, `${shot} forward ${forward} right ${right}`).toBeLessThan(0.02);
        }
      }
    }
  });

  it("counts a shuttle that drops on the hitter's own side of the net as not in", () => {
    expect(inSinglesCourt(0, 0.01, -1)).toBe(false);
    expect(inSinglesCourt(0, -0.01, -1)).toBe(true);
    expect(inSinglesCourt(0, 0, -1)).toBe(false);
  });

  it("serves into the receiver's diagonal court from either end and either side", () => {
    for (const end of [1, -1] as const) {
      for (const court of ["right", "left"] as const) {
        for (const right of [-1, 0, 1]) {
          for (const shot of ["serveHigh", "serveShort"] as const) {
            const t = shotTarget(shot, end, v3(0, 1.1, end * 2.5), { right, forward: 0 }, "perfect", makeRng(3), court);
            expect(inServiceCourt(t.x, t.z, -end as 1 | -1, court)).toBe(true);
            expect(Math.abs(t.z)).toBeGreaterThan(COURT.shortService);
          }
        }
      }
    }
  });
});
