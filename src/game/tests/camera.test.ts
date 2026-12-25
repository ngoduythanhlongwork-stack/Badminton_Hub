import { describe, expect, it } from "vitest";
import { createFollow, fitCamera, FOLLOW_MARGIN, keyPoints, liftFor, lifted, project, projectsInside, safeAreaFor, stepFollow } from "../src/render/camera";

const SCREENS: Array<[string, number]> = [
  ["desktop 16:9", 16 / 9],
  ["tablet 4:3", 4 / 3],
  ["square", 1],
  ["phone upright 9:16", 9 / 16],
  ["tall phone upright 9:19.5", 9 / 19.5],
  ["phone on its side 19.5:9", 19.5 / 9],
];

describe("court-fitting camera", () => {
  it.each(SCREENS)("shows the whole court and the air over the net on a %s screen", (_name, aspect) => {
    for (const end of [1, -1] as const) {
      const pose = fitCamera(aspect, end);
      for (const p of keyPoints(end)) expect(projectsInside(pose, aspect, p)).toBe(true);
    }
  });

  it.each(SCREENS)("keeps the near baseline above the touch controls on a %s screen", (_name, aspect) => {
    const pose = fitCamera(aspect, 1);
    const baseline = project(pose, aspect, { x: 0, y: 0, z: 6.7 })!;
    expect(baseline.y).toBeGreaterThanOrEqual(-1 + 2 * safeAreaFor(aspect).bottom);
  });

  it("does not sit so far back that the court becomes tiny: the near baseline spans most of the width", () => {
    for (const [, aspect] of SCREENS.filter(([, a]) => a < 1)) {
      const pose = fitCamera(aspect, 1);
      const left = project(pose, aspect, { x: -3.05, y: 0, z: 6.7 })!;
      const right = project(pose, aspect, { x: 3.05, y: 0, z: 6.7 })!;
      expect(right.x - left.x).toBeGreaterThan(1.3);
    }
  });

  it("mirrors exactly for the other end, and looks from behind the player towards the net", () => {
    const a = fitCamera(16 / 9, 1);
    const b = fitCamera(16 / 9, -1);
    expect(b.position.z).toBeCloseTo(-a.position.z, 9);
    expect(b.position.y).toBeCloseTo(a.position.y, 9);
    expect(b.target.z).toBeCloseTo(-a.target.z, 9);
    expect(a.position.z).toBeGreaterThan(6.7);
    expect(a.target.z).toBeLessThan(a.position.z);
  });

  it("reports a point behind the camera as off screen", () => {
    const pose = fitCamera(16 / 9, 1);
    expect(projectsInside(pose, 16 / 9, { x: 0, y: 1, z: pose.position.z + 5 })).toBe(false);
  });
});

describe("following a high shuttle", () => {
  it.each(SCREENS)("brings a shuttle 6 m up over the net back under the top edge on a %s screen", (_name, aspect) => {
    for (const end of [1, -1] as const) {
      const base = fitCamera(aspect, end);
      const high = { x: 0, y: 6, z: 0 };
      const pose = lifted(base, liftFor(base, aspect, [high]));
      expect(project(pose, aspect, high)!.y).toBeLessThanOrEqual(1 - 2 * FOLLOW_MARGIN + 1e-9);
      // The player must not be pushed off the bottom, nor the far baseline off the top, to make room.
      const near = project(pose, aspect, { x: 0, y: 0, z: end * 6.7 })!;
      const before = project(base, aspect, { x: 0, y: 0, z: end * 6.7 })!;
      expect(near.y).toBeGreaterThanOrEqual(before.y - 0.06);
      expect(Math.abs(project(pose, aspect, { x: 0, y: 0, z: -end * 6.7 })!.y)).toBeLessThan(1);
    }
  });

  it("leaves the camera alone while the rally stays low", () => {
    for (const [, aspect] of SCREENS) expect(liftFor(fitCamera(aspect, 1), aspect, [{ x: 0, y: 3, z: 0 }])).toBe(0);
  });

  it("gets there without a jump and is back within a second and a half", () => {
    const base = fitCamera(16 / 9, 1);
    const f = createFollow();
    let last = lifted(base, f.lift).position;
    let biggest = 0;
    for (let i = 0; i < 60; i += 1) {
      stepFollow(f, 0.6, 1 / 60);
      const at = lifted(base, f.lift).position;
      biggest = Math.max(biggest, Math.hypot(at.x - last.x, at.y - last.y, at.z - last.z));
      last = at;
    }
    expect(f.lift).toBeGreaterThan(0.57);
    expect(f.lift).toBeLessThanOrEqual(0.6 + 1e-6);
    // The full move is 3.6 m; no frame takes more than a twentieth of it.
    expect(biggest).toBeLessThan(0.18);
    for (let i = 0; i < 90; i += 1) stepFollow(f, 0, 1 / 60);
    expect(f.lift).toBeLessThan(0.01);
  });

  it("is steady when a frame takes a long time", () => {
    // One quarter-second step taken whole would throw the camera far past where it is going and back again.
    const f = createFollow();
    for (let i = 0; i < 8; i += 1) {
      stepFollow(f, 0.5, 0.25);
      expect(f.lift).toBeGreaterThan(0);
      expect(f.lift).toBeLessThanOrEqual(0.5 + 1e-6);
    }
    expect(f.lift).toBeGreaterThan(0.49);
    expect(Math.abs(f.vel)).toBeLessThan(0.05);
  });
});
