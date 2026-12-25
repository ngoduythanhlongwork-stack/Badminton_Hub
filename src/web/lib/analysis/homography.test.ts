import { describe, expect, it } from "vitest";
import { COURT_CORNERS, COURT_LENGTH, COURT_WIDTH, type Quad } from "./court";
import { homography, isUsableQuad, project } from "./homography";

// Corners of a real court filmed from behind the near baseline, in 3840 × 2160 pixels.
const FILMED: Quad = [
  { x: 435, y: 2010 },
  { x: 3396, y: 1980 },
  { x: 2355, y: 598 },
  { x: 1495, y: 598 },
];

describe("homography", () => {
  it("puts each marked corner on its court corner, so feet on a line land on that line", () => {
    const h = homography(FILMED, COURT_CORNERS)!;
    FILMED.forEach((corner, index) => {
      const onCourt = project(h, corner);
      expect(onCourt.x).toBeCloseTo(COURT_CORNERS[index].x, 6);
      expect(onCourt.y).toBeCloseTo(COURT_CORNERS[index].y, 6);
    });
  });

  it("keeps the perspective: the middle of the frame's court is nearer the camera than the court's middle", () => {
    const h = homography(FILMED, COURT_CORNERS)!;
    // Halfway up the image between the baselines is well short of the net, because the far half is foreshortened.
    const halfwayUp = project(h, { x: 1920, y: (2010 + 598) / 2 });
    expect(halfwayUp.y).toBeGreaterThan(1);
    expect(halfwayUp.y).toBeLessThan(COURT_LENGTH / 2 - 1.5);
    expect(halfwayUp.x).toBeGreaterThan(0);
    expect(halfwayUp.x).toBeLessThan(COURT_WIDTH);
  });

  it("goes back to the frame through the opposite map, for drawing court lines over the video", () => {
    const toCourt = homography(FILMED, COURT_CORNERS)!;
    const toFrame = homography(COURT_CORNERS, FILMED)!;
    const pixel = { x: 1800, y: 1200 };
    const back = project(toFrame, project(toCourt, pixel));
    expect(back.x).toBeCloseTo(pixel.x, 4);
    expect(back.y).toBeCloseTo(pixel.y, 4);
  });

  it("refuses corners that lie on one line", () => {
    const line: Quad = [
      { x: 0, y: 0 },
      { x: 1, y: 1 },
      { x: 2, y: 2 },
      { x: 3, y: 3 },
    ];
    expect(homography(line, COURT_CORNERS)).toBeNull();
  });
});

describe("isUsableQuad", () => {
  it("accepts a filmed court", () => {
    expect(isUsableQuad(FILMED)).toBe(true);
  });

  it("refuses corners dragged across each other", () => {
    const crossed: Quad = [FILMED[0], FILMED[1], FILMED[3], FILMED[2]];
    expect(isUsableQuad(crossed)).toBe(false);
  });

  it("refuses corners swapped left for right, which would mirror every player", () => {
    const mirrored: Quad = [FILMED[1], FILMED[0], FILMED[3], FILMED[2]];
    expect(isUsableQuad(mirrored)).toBe(false);
  });

  it("refuses corners swapped near for far, which would put each pair on the other side of the net", () => {
    const upsideDown: Quad = [FILMED[2], FILMED[3], FILMED[0], FILMED[1]];
    expect(isUsableQuad(upsideDown)).toBe(false);
  });

  it("refuses a court squashed flat", () => {
    const flat: Quad = [
      { x: 0, y: 100.5 },
      { x: 1000, y: 100.5 },
      { x: 1000, y: 100 },
      { x: 0, y: 100 },
    ];
    expect(isUsableQuad(flat)).toBe(false);
  });
});
