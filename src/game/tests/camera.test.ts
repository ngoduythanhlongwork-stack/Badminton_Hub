import { describe, expect, it } from "vitest";
import { fitCamera, keyPoints, project, projectsInside, safeAreaFor } from "../src/render/camera";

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
