import { describe, expect, it } from "vitest";
import { BOUNDS, MOVE, newPlayer, stepPlayer, type PlayerInput } from "../src/sim/player";
import { DT } from "../src/sim/shuttle";

const go = (right: number, forward: number): PlayerInput => ({ right, forward, action: null });

describe("player movement", () => {
  it("never runs faster than its top speed, even on a diagonal", () => {
    const p = newPlayer("A");
    p.pos.z = 4;
    let top = 0;
    for (let i = 0; i < 240; i += 1) {
      stepPlayer(p, go(1, -1), 1, i * DT, DT, false);
      top = Math.max(top, Math.hypot(p.vel.x, p.vel.z));
    }
    expect(top).toBeLessThanOrEqual(MOVE.maxSpeed + 1e-9);
    expect(top).toBeGreaterThan(MOVE.maxSpeed * 0.99);
  });

  it("needs time to turn round: no instant reversal at full speed", () => {
    const p = newPlayer("A");
    p.pos.z = 4;
    p.pos.x = -3;
    let t = 0;
    for (let i = 0; i < 60; i += 1, t += DT) stepPlayer(p, go(1, 0), 1, t, DT, false);
    expect(p.vel.x).toBeCloseTo(MOVE.maxSpeed, 5);
    let turn = 0;
    while (p.vel.x > -4) {
      stepPlayer(p, go(-1, 0), 1, t, DT, false);
      t += DT;
      turn += DT;
    }
    expect(turn).toBeGreaterThan(0.25);
    expect(turn).toBeLessThan(0.5);
  });

  it("maps forward to the net from either end", () => {
    const a = newPlayer("A");
    a.pos.z = 4;
    const b = newPlayer("B");
    b.pos.z = -4;
    for (let i = 0; i < 30; i += 1) {
      stepPlayer(a, go(1, 1), 1, i * DT, DT, false);
      stepPlayer(b, go(1, 1), -1, i * DT, DT, false);
    }
    expect(a.pos.z).toBeLessThan(4);
    expect(a.pos.x).toBeGreaterThan(0);
    expect(b.pos.z).toBeGreaterThan(-4);
    expect(b.pos.x).toBeLessThan(0);
  });

  it("cannot walk into or through the net, or far off the court", () => {
    const p = newPlayer("A");
    p.pos.z = 1;
    for (let i = 0; i < 600; i += 1) stepPlayer(p, go(1, 1), 1, i * DT, DT, false);
    expect(p.pos.z).toBeCloseTo(BOUNDS.minDepth, 6);
    expect(p.pos.x).toBeCloseTo(BOUNDS.maxAcross, 6);
  });

  it("is rooted for a moment after a full-stretch lunge", () => {
    const p = newPlayer("A");
    p.pos.z = 4;
    p.lockedUntil = 1;
    for (let i = 0; i < 30; i += 1) stepPlayer(p, go(1, 0), 1, i * DT, DT, false);
    expect(p.pos.x).toBe(0);
  });

  it("cannot run at full speed while swinging", () => {
    // Hitting on the move costs ground: otherwise there is no reason to get set before the shot.
    const run = (swinging: boolean) => {
      const p = newPlayer("A");
      p.pos.z = 4;
      if (swinging) {
        p.stroke = { action: "clear", serve: false, family: "overhead", hand: "fore", startedAt: 0, hitAt: 5, endsAt: 10, resolved: false, aim: { right: 0, forward: 0 }, reachFor: { x: 0, y: 2, z: 4 }, grade: null, dive: null, lift: 0 };
      }
      // Long enough to reach top speed, short enough not to reach the side of the yard.
      for (let i = 0; i < 40; i += 1) stepPlayer(p, go(1, 0), 1, i * DT, DT, false);
      return Math.hypot(p.vel.x, p.vel.z);
    };
    expect(run(false)).toBeCloseTo(MOVE.maxSpeed, 3);
    expect(run(true)).toBeCloseTo(MOVE.maxSpeed * MOVE.strokeSlow, 3);
  });

  it("stands still while frozen for the serve", () => {
    const p = newPlayer("A");
    p.pos.z = 4;
    p.vel.x = 3;
    stepPlayer(p, go(1, 1), 1, 0, DT, true);
    expect(p.vel.x).toBe(0);
    expect(p.pos.z).toBe(4);
  });
});
