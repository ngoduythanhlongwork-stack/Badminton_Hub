import { describe, expect, it } from "vitest";
import { createStepper } from "../src/app/loop";
import { DT } from "../src/sim/shuttle";

describe("fixed-step loop", () => {
  it("runs two simulation steps for one 60 Hz frame", () => {
    let n = 0;
    const s = createStepper(() => (n += 1));
    expect(s.advance(1 / 60)).toBe(2);
    expect(n).toBe(2);
  });

  it("keeps the remainder of a frame for the next one", () => {
    let n = 0;
    const s = createStepper(() => (n += 1));
    s.advance(DT * 1.5);
    expect(n).toBe(1);
    expect(s.alpha()).toBeCloseTo(0.5, 5);
    s.advance(DT * 0.5);
    expect(n).toBe(2);
  });

  it("does not fast-forward after a long gap: five seconds away is eight steps, then normal pace", () => {
    let n = 0;
    const s = createStepper(() => (n += 1));
    expect(s.advance(5)).toBe(8);
    expect(s.advance(1 / 60)).toBe(2);
    expect(n).toBe(10);
  });

  it("ignores a clock that runs backwards", () => {
    let n = 0;
    const s = createStepper(() => (n += 1));
    expect(s.advance(-1)).toBe(0);
    expect(n).toBe(0);
  });
});
