import { describe, expect, it } from "vitest";
import type { Quad } from "./court";
import { cropFor, feetOf, shirtColour } from "./frame";
import { INPUT_SIZE } from "./yolox";

const FILMED: Quad = [
  { x: 435, y: 2010 },
  { x: 3396, y: 1980 },
  { x: 2355, y: 598 },
  { x: 1495, y: 598 },
];

describe("cropFor", () => {
  it("leaves room above the far baseline for the far players' bodies", () => {
    const crop = cropFor(FILMED, 3840, 2160);
    // The far players' heads were at y ≈ 390 in this clip.
    expect(crop.y).toBeLessThan(390);
    expect(crop.x).toBeLessThan(435);
    expect(crop.x + crop.width).toBeGreaterThan(3396);
  });

  it("never reaches outside the frame", () => {
    const crop = cropFor(FILMED, 3840, 2160);
    expect(crop.x).toBeGreaterThanOrEqual(0);
    expect(crop.y).toBeGreaterThanOrEqual(0);
    expect(crop.x + crop.width).toBeLessThanOrEqual(3840);
    expect(crop.y + crop.height).toBeLessThanOrEqual(2160);
  });
});

describe("feetOf", () => {
  it("is the middle of the bottom edge, where the shoes touch the floor", () => {
    expect(feetOf({ x: 100, y: 50, width: 40, height: 120, score: 1 })).toEqual({ x: 120, y: 170 });
  });
});

describe("shirtColour", () => {
  it("reads the chest, not the floor around the person or their legs", () => {
    const pixels = new Uint8ClampedArray(INPUT_SIZE * INPUT_SIZE * 4).fill(0);
    // A 40 × 100 person at (100, 100): blue shirt in the upper half, white shorts below.
    for (let y = 100; y < 200; y += 1) {
      for (let x = 100; x < 140; x += 1) {
        pixels.set(y < 150 ? [20, 40, 220, 255] : [255, 255, 255, 255], (y * INPUT_SIZE + x) * 4);
      }
    }
    expect(shirtColour(pixels, { x: 100, y: 100, width: 40, height: 100 })).toEqual([20, 40, 220]);
  });

  it("has no colour for a box that falls outside the picture", () => {
    const pixels = new Uint8ClampedArray(INPUT_SIZE * INPUT_SIZE * 4);
    expect(shirtColour(pixels, { x: INPUT_SIZE + 20, y: 10, width: 30, height: 80 })).toBeUndefined();
  });
});
