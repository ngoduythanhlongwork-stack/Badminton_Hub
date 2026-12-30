import { describe, expect, it } from "vitest";
import { createQuality } from "../src/render/quality";

/** Feeds `seconds` of frames whose length depends on the settings in force, as a real device's would. */
function run(q: ReturnType<typeof createQuality>, seconds: number, frameMs: (pixelRatio: number, shadows: boolean, post: boolean) => number): number {
  let changes = 0;
  for (let t = 0; t < seconds * 1000; ) {
    const ms = frameMs(q.now().pixelRatio, q.now().shadows, q.now().post);
    if (q.frame(ms)) changes += 1;
    t += ms;
  }
  return changes;
}

describe("picture quality", () => {
  it("is left alone while frames are quick", () => {
    const q = createQuality(2);
    expect(run(q, 60, () => 16.7)).toBe(0);
    expect(q.now()).toEqual({ pixelRatio: 2, shadows: true, post: true });
  });

  it("ignores a stutter: a few slow frames among quick ones", () => {
    const q = createQuality(2);
    let i = 0;
    expect(run(q, 60, () => ((i += 1) % 4 === 0 ? 40 : 16.7))).toBe(0);
    expect(q.now().pixelRatio).toBe(2);
  });

  it("draws fewer pixels when that is what makes frames slow, and stops once they are quick again", () => {
    // A weak graphics chip: the time goes with the number of pixels.
    const q = createQuality(2);
    run(q, 60, (ratio) => 6 + 9 * ratio * ratio);
    expect(q.now().pixelRatio).toBeLessThan(2);
    expect(q.now().pixelRatio).toBeGreaterThanOrEqual(1);
    expect(q.now().shadows).toBe(true);
    // The glow was tried first, bought nothing, and was put back.
    expect(q.now().post).toBe(true);
  });

  it("gives up the glow before anything else, and nothing more when that was enough", () => {
    const q = createQuality(2);
    run(q, 60, (_ratio, _shadows, post) => (post ? 30 : 15));
    expect(q.now()).toEqual({ pixelRatio: 2, shadows: true, post: false });
  });

  it("keeps the glow off when frames turn slow again later for another reason", () => {
    // The glow was what slowed the schoolyard. The hall is heavier: there the pixels are the next thing to give
    // up. Putting the glow back on, because frames are slow again, would make the hall slower still.
    const q = createQuality(1.5);
    run(q, 30, (_ratio, _shadows, post) => (post ? 28 : 20));
    expect(q.now()).toEqual({ pixelRatio: 1.5, shadows: true, post: false });
    run(q, 60, (ratio, _shadows, post) => 14 * ratio + 8 + (post ? 8 : 0));
    expect(q.now().post).toBe(false);
    expect(q.now().pixelRatio).toBeLessThan(1.5);
  });

  it("gives up the shadows only after the pixels", () => {
    const q = createQuality(1);
    run(q, 120, (ratio, shadows) => 18 * ratio + (shadows ? 14 : 0));
    expect(q.now()).toEqual({ pixelRatio: 0.75, shadows: false, post: true });
  });

  it("puts the picture back when giving something up did not help", () => {
    // A phone saving power shows 30 frames a second whatever it is asked to draw. Blurring the game for it, and
    // then taking the shadows away, would cost the player the picture and buy nothing.
    const q = createQuality(2);
    const changes = run(q, 120, () => 33.3);
    expect(q.now()).toEqual({ pixelRatio: 2, shadows: true, post: true });
    // The glow off and on again, one step down in pixels and back, and then it is left alone.
    expect(changes).toBe(4);
  });
});
