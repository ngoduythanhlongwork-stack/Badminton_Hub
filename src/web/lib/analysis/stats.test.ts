import { describe, expect, it } from "vitest";
import type { Point } from "./court";
import { analysisStats, HEAT_COLUMNS, HEAT_ROWS, pairStats, playerStats } from "./stats";
import { finishTracks, type Frame, type Track } from "./tracking";

const track = (points: Point[], seen = 1): Track => ({ points, seen });

/** A straight walk from `from` to `to` in `steps` equal steps. */
function walk(from: Point, to: Point, steps: number): Point[] {
  return Array.from({ length: steps + 1 }, (_, i) => ({
    x: from.x + ((to.x - from.x) * i) / steps,
    y: from.y + ((to.y - from.y) * i) / steps,
  }));
}

describe("playerStats", () => {
  it("measures a 4 m run in 2 s as 4 m at 2 m/s", () => {
    const stats = playerStats(track(walk({ x: 1, y: 3 }, { x: 5, y: 3 }, 10)), "near", 0.2);
    expect(stats.distance).toBeCloseTo(4, 6);
    expect(stats.movingSeconds).toBeCloseTo(2, 6);
    expect(stats.movingSpeed).toBeCloseTo(2, 6);
    expect(stats.topSpeed).toBeCloseTo(2, 6);
  });

  it("does not count standing still as moving", () => {
    const stood = Array.from({ length: 20 }, () => ({ x: 3, y: 3 }));
    const stats = playerStats(track([...stood, ...walk({ x: 3, y: 3 }, { x: 3, y: 5 }, 5)]), "near", 0.2);
    expect(stats.movingSeconds).toBeCloseTo(1, 6);
    expect(stats.movingSpeed).toBeCloseTo(2, 6);
  });

  it("takes the top speed from the fast 5%, not from the average", () => {
    const slow = walk({ x: 0, y: 3 }, { x: 5.7, y: 3 }, 38);
    const sprint = walk({ x: 5.7, y: 3 }, { x: 7.7, y: 3 }, 2);
    const stats = playerStats(track([...slow, ...sprint.slice(1)]), "near", 0.2);
    expect(stats.topSpeed).toBeCloseTo(5, 6);
    expect(stats.movingSpeed).toBeLessThan(1);
  });

  it("never shows a top speed below the speed while moving, so the two rows cannot contradict each other", () => {
    // One quick step in a short clip is the step the 5% cut drops.
    const stood = Array.from({ length: 21 }, () => ({ x: 3, y: 3 }));
    const stats = playerStats(track([...stood, { x: 3.3, y: 3 }]), "near", 0.2);
    expect(stats.movingSpeed).toBeCloseTo(1.5, 6);
    expect(stats.topSpeed).toBeCloseTo(1.5, 6);
  });

  it("does not turn ten minutes of a standing player's tremble into distance", () => {
    // A box's bottom edge trembles every frame, more so beyond the net. Summed step by step that
    // reads as tens of metres for someone who never moved.
    let seed = 7;
    const noise = (size: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return (seed / 2147483648 - 0.5) * 2 * size;
    };
    const frames: Frame[] = Array.from({ length: 3000 }, () => [null, { x: 3 + noise(0.05), y: 11 + noise(0.15) }]);
    const [, far] = finishTracks(frames, "SINGLES");
    const stats = playerStats(far, "far", 0.2);
    expect(stats.distance).toBeLessThan(5);
    expect(stats.movingSeconds).toBeLessThan(10);
  });

  it("splits the clip by distance from the net, on either side of it", () => {
    const atNet = { x: 3, y: 6 };
    const atBack = { x: 3, y: 0.5 };
    const near = playerStats(track([atNet, atNet, atNet, atBack]), "near", 0.2);
    expect(near.depth).toEqual({ front: 0.75, middle: 0, back: 0.25 });
    const far = playerStats(
      track([
        { x: 3, y: 7.4 },
        { x: 3, y: 10 },
        { x: 3, y: 13 },
        { x: 3, y: 13 },
      ]),
      "far",
      0.2,
    );
    expect(far.depth).toEqual({ front: 0.25, middle: 0.25, back: 0.5 });
  });

  it("names left and right as the court is drawn, on both sides of the net", () => {
    // A far player on the picture's left is listed as "bên trái" and drawn on the left: their
    // numbers must say left too, not their own left as they face the camera.
    expect(playerStats(track([{ x: 1, y: 3 }]), "near", 0.2).lateral).toEqual({ left: 1, right: 0 });
    expect(playerStats(track([{ x: 1, y: 10 }]), "far", 0.2).lateral).toEqual({ left: 1, right: 0 });
    expect(playerStats(track([{ x: 5, y: 10 }]), "far", 0.2).lateral).toEqual({ left: 0, right: 1 });
  });

  it("keeps the heat grid the way the court is drawn: rows from the near baseline, columns from the left", () => {
    const nearLeft = playerStats(track([{ x: 0.5, y: 0.5 }]), "near", 0.2).heat;
    expect(nearLeft.indexOf(1)).toBe(0);
    const farRight = playerStats(track([{ x: 5.9, y: 13 }]), "far", 0.2).heat;
    expect(farRight.indexOf(1)).toBe(HEAT_ROWS * HEAT_COLUMNS - 1);
    const nearRight = playerStats(track([{ x: 5.9, y: 0.5 }]), "near", 0.2).heat;
    expect(nearRight.indexOf(1)).toBe(HEAT_COLUMNS - 1);
  });

  it("covers more of the half the more of it the player visits", () => {
    const corner = playerStats(track(Array.from({ length: 30 }, () => ({ x: 0.5, y: 0.5 }))), "near", 0.2);
    expect(corner.coverage).toBeCloseTo(1 / 42, 6);
    const sweep = playerStats(track(walk({ x: 0.5, y: 0.5 }, { x: 5.6, y: 0.5 }, 30)), "near", 0.2);
    expect(sweep.coverage).toBeCloseTo(HEAT_COLUMNS / 42, 6);
    expect(sweep.heat.reduce((sum, share) => sum + share, 0)).toBeCloseTo(1, 6);
  });

  it("answers zeros for a player who was never found", () => {
    const stats = playerStats(track([], 0), "far", 0.2);
    expect(stats.distance).toBe(0);
    expect(stats.seen).toBe(0);
    expect(stats.depth).toEqual({ front: 0, middle: 0, back: 0 });
  });
});

describe("pairStats", () => {
  it("calls partners front-and-back when they differ more in depth than across", () => {
    const front = track([
      { x: 3, y: 6 },
      { x: 1.5, y: 3 },
    ]);
    const back = track([
      { x: 3.5, y: 2 },
      { x: 4.5, y: 3 },
    ]);
    const pair = pairStats(front, back)!;
    expect(pair.frontBack).toBe(0.5);
    expect(pair.spacing).toBeCloseTo((Math.hypot(0.5, 4) + 3) / 2, 6);
  });

  it("has nothing to say when a partner was never found", () => {
    expect(pairStats(track([{ x: 1, y: 1 }]), track([], 0))).toBeNull();
  });
});

describe("analysisStats", () => {
  it("pairs partners in doubles and nobody in singles", () => {
    const here = track([{ x: 3, y: 3 }]);
    const there = track([{ x: 3, y: 10 }]);
    expect(analysisStats([here, there], "SINGLES", 0.2).pairs).toEqual([]);
    const doubles = analysisStats([here, here, there, there], "DOUBLES", 0.2);
    expect(doubles.pairs).toHaveLength(2);
    expect(doubles.players.map((p) => p.side)).toEqual(["near", "near", "far", "far"]);
  });
});
