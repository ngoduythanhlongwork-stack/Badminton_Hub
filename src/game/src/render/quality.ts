/** A frame longer than this, in milliseconds, counts as slow: under about 42 frames a second. */
const SLOW_MS = 24;
/** How many more slow frames than quick ones it takes before anything is given up: a second and a half of them. */
const PATIENCE = 90;
const LOWEST_RATIO = 0.75;
/** A step down must shorten frames by at least this share, or it was not what made them slow. */
const WORTH = 0.1;

export interface Quality {
  pixelRatio: number;
  shadows: boolean;
  /** The glow round bright things and the darkened corners: a few more passes over the picture. */
  post: boolean;
}

/**
 * Decides what to give up when frames run slow: first the glow, then pixels, a quarter at a time, then the sun's
 * shadows, which cost a second pass over the scene.
 *
 * A step that buys nothing is taken back. If that step was the glow, the pixels are still tried. If giving up
 * pixels bought nothing either, nothing more is tried: that is a screen that is slow by itself (a phone saving
 * power draws 30 frames a second however little it is asked to draw), and blurring the picture for it would be a
 * loss with no gain.
 *
 * A step that made frames quick is kept for good: if frames turn slow again later (a heavier court), that is a
 * new question, answered by the next step down and not by taking this one back.
 */
export function createQuality(pixelRatio: number) {
  const now: Quality = { pixelRatio, shadows: true, post: true };
  let slow = 0;
  let quick = 0;
  let mean = 0;
  let settled = false;
  let glowTried = false;
  let step: { was: Quality; mean: number; glow: boolean } | null = null;

  return {
    now: (): Quality => now,
    /** Told how long the last frame took. True when the settings have just changed. */
    frame(ms: number): boolean {
      const took = Math.min(ms, 100);
      mean = mean === 0 ? took : mean + (took - mean) * 0.05;
      if (settled) return false;
      slow = ms > SLOW_MS ? slow + 1 : Math.max(0, slow - 2);
      quick = ms > SLOW_MS ? 0 : quick + 1;
      if (step && quick > PATIENCE) step = null;
      if (slow <= PATIENCE) return false;
      slow = 0;
      if (step && mean > step.mean * (1 - WORTH)) {
        Object.assign(now, step.was);
        settled = !step.glow;
        step = null;
        return true;
      }
      if (!glowTried) {
        glowTried = true;
        step = { was: { ...now }, mean, glow: true };
        now.post = false;
        return true;
      }
      if (now.pixelRatio <= LOWEST_RATIO && !now.shadows) {
        settled = true;
        return false;
      }
      step = { was: { ...now }, mean, glow: false };
      if (now.pixelRatio > LOWEST_RATIO) now.pixelRatio = Math.max(LOWEST_RATIO, now.pixelRatio - 0.25);
      else now.shadows = false;
      return true;
    },
  };
}
