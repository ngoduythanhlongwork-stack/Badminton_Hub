import { describe, expect, it } from "vitest";
import { solveLimb } from "../src/render/character/ik";
import { dist, sub, v3 } from "../src/sim/vec";

const finite = (p: { x: number; y: number; z: number }) => Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z);

describe("two-bone limb", () => {
  const hip = v3(0.1, 0.9, 0);

  it("puts the foot on a target within reach and keeps both bones their length", () => {
    // A leg that changed length between frames would read as rubber; a foot off its target would read as sliding.
    for (const target of [v3(0.1, 0.02, 0.15), v3(0.3, 0.1, -0.2), v3(0.1, 0.4, 0.5), v3(-0.1, 0.05, 0)]) {
      const { mid, end } = solveLimb(hip, target, 0.45, 0.47, v3(0, 0, 1));
      expect(dist(end, target)).toBeLessThan(1e-3);
      expect(dist(hip, mid)).toBeCloseTo(0.45, 3);
      expect(dist(mid, end)).toBeCloseTo(0.47, 3);
    }
  });

  it("bends the joint towards the hint, so a knee never folds backwards", () => {
    const { mid } = solveLimb(hip, v3(0.1, 0.2, 0.1), 0.45, 0.47, v3(0, 0, 1));
    const straight = v3(0.1, 0.55, 0.05);
    expect(sub(mid, straight).z).toBeGreaterThan(0);
    const back = solveLimb(hip, v3(0.1, 0.2, 0.1), 0.45, 0.47, v3(0, 0, -1));
    expect(sub(back.mid, straight).z).toBeLessThan(0);
  });

  it("points a straight limb at a target it cannot reach", () => {
    const target = v3(0.1, 0.9, 3);
    const { mid, end } = solveLimb(hip, target, 0.45, 0.47, v3(0, 1, 0));
    expect(dist(hip, end)).toBeCloseTo(0.92, 3);
    expect(end.z).toBeCloseTo(0.92, 3);
    expect(dist(hip, mid) + dist(mid, end)).toBeCloseTo(0.92, 2);
  });

  it("gives usable numbers for the awkward cases", () => {
    expect(finite(solveLimb(hip, hip, 0.45, 0.47, v3(0, 0, 1)).mid)).toBe(true);
    // Hint along the limb's own line.
    const along = solveLimb(hip, v3(0.1, 0.3, 0), 0.45, 0.47, v3(0, -1, 0));
    expect(finite(along.mid)).toBe(true);
    expect(dist(hip, along.mid)).toBeCloseTo(0.45, 3);
  });
});
