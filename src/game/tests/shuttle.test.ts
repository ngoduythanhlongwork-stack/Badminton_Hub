import { describe, expect, it } from "vitest";
import { DT, newShuttle, stepShuttle, TERMINAL_SPEED } from "../src/sim/shuttle";
import { v3 } from "../src/sim/vec";

const flying = (pos = v3(0, 2, 3), vel = v3()) => {
  const s = newShuttle(pos);
  s.vel = vel;
  s.state = "flying";
  return s;
};

describe("shuttle flight", () => {
  it("falls at the terminal speed of a feather shuttle, not faster and faster like a ball", () => {
    const s = flying(v3(0, 12, 3));
    let last = 0;
    while (stepShuttle(s, DT) !== "landed") last = -s.vel.y;
    expect(last).toBeGreaterThan(TERMINAL_SPEED * 0.98);
    expect(last).toBeLessThan(TERMINAL_SPEED * 1.02);
  });

  it("loses most of its pace within half a second of leaving the racket", () => {
    const s = flying(v3(0, 50, 6), v3(0, 0, -50));
    for (let i = 0; i < 60; i += 1) stepShuttle(s, DT);
    expect(Math.hypot(s.vel.x, s.vel.z)).toBeLessThan(12);
  });

  it("is stopped by the net below the tape and falls on the hitter's side", () => {
    const s = flying(v3(0, 1.2, 2), v3(0, 0, -20));
    const seen: string[] = [];
    for (let i = 0; i < 400 && s.state === "flying"; i += 1) seen.push(stepShuttle(s, DT));
    expect(seen).toContain("net");
    expect(s.touchedNet).toBe(true);
    expect(s.netClearance).toBeLessThan(0);
    expect(s.pos.z).toBeGreaterThan(0);
  });

  it("passes over the tape untouched", () => {
    const s = flying(v3(0, 2.2, 2), v3(0, 0, -20));
    while (s.state === "flying") stepShuttle(s, DT);
    expect(s.touchedNet).toBe(false);
    expect(s.netClearance).toBeGreaterThan(0);
    expect(s.pos.z).toBeLessThan(0);
  });

  it("stays where it is while held or down", () => {
    const s = newShuttle(v3(1, 1, 1));
    expect(stepShuttle(s, DT)).toBe("none");
    expect(s.pos).toEqual(v3(1, 1, 1));
  });
});
