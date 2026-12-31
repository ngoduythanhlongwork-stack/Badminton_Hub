import { describe, expect, it } from "vitest";
import { predictFlight, solveLaunch } from "../src/sim/ballistics";
import { NO_INPUT, type Action, type Grade } from "../src/sim/player";
import { FORMATS } from "../src/sim/rules";
import { DT } from "../src/sim/shuttle";
import { createWorld, FLICK, pressPlan, stepWorld, WINDUP, windupFor, type World } from "../src/sim/world";

/**
 * A stands still, four metres from the net. B's shot is on its way to land `behind` metres past A's feet and
 * `across` metres to the side, coming down at about `elevation` degrees.
 */
function incoming(behind: number, across: number, elevation: number): World {
  const w = createWorld({ format: FORMATS.quick, seed: 1, firstServer: "A" });
  w.phase = "rally";
  w.players.A.pos = { x: 0, y: 0, z: 4 };
  const from = { x: 0, y: 2.4, z: -5 };
  w.shuttle.pos = { ...from };
  w.shuttle.vel = solveLaunch(from, { x: across, y: 0, z: 4 + behind }, { mode: "angle", elevationDeg: elevation });
  w.shuttle.state = "flying";
  w.lastHitter = "B";
  w.rallyHits = 2;
  w.flight = predictFlight(w.shuttle.pos, w.shuttle.vel);
  w.flightStart = w.time;
  return w;
}

interface Swing {
  grade: Grade;
  /** How high the shuttle was struck; 0 for a miss. */
  at: number;
  /** Seconds from the press to the racket coming through. */
  took: number;
  dived: boolean;
}

/** Lets the shuttle fall to `pressAt` metres, presses `action` as it is (no held press), and plays the stroke out. */
function pressWhenAt(w: World, action: Action, pressAt: number): Swing {
  while (!(w.shuttle.vel.y < 0 && w.shuttle.pos.y <= pressAt) && w.phase === "rally") stepWorld(w, { A: NO_INPUT, B: NO_INPUT });
  const events = stepWorld(w, { A: { right: 0, forward: 0, action }, B: NO_INPUT });
  const stroke = w.players.A.stroke!;
  const took = stroke.hitAt - stroke.startedAt;
  const dived = stroke.dive !== null;
  while (!stroke.resolved && w.phase !== "over") events.push(...stepWorld(w, { A: NO_INPUT, B: NO_INPUT }));
  const hit = events.find((e) => e.type === "hit" && e.side === "A");
  return { grade: stroke.grade!, at: hit?.type === "hit" ? hit.at.y : 0, took, dived };
}

const ACTIONS: Action[] = ["clear", "drop", "smash", "drive"];

describe("a press that comes late at a low shuttle", () => {
  // In the second blind play test 69 misses in 97 were presses at a shuttle already under 0.8 m: the racket came
  // through a full wind-up later, over a shuttle that was on the floor by then.
  it.each(ACTIONS)("is a quick flick under it, not a full swing at the floor: %s", (action) => {
    for (const pressAt of [0.75, 0.6, 0.5]) {
      const swing = pressWhenAt(incoming(-0.75, 0.45, 50), action, pressAt);
      expect(swing.grade, `${pressAt} m`).not.toBe("miss");
      expect(swing.at, `${pressAt} m`).toBeGreaterThanOrEqual(FLICK.floor - 1e-9);
      expect(swing.dived, `${pressAt} m`).toBe(false);
    }
  });

  it("comes through sooner than the button's own wind-up, but never in less than the shortest flick", () => {
    const swing = pressWhenAt(incoming(-0.75, 0.45, 50), "smash", 0.6);
    expect(swing.took).toBeLessThan(windupFor(WINDUP.smash) - 1e-9);
    expect(swing.took).toBeGreaterThanOrEqual(FLICK.windup - 1e-9);
  });

  it("is a save and no more: never 'Chuẩn', however it is timed", () => {
    const grades = new Set<Grade>();
    for (const action of ACTIONS) {
      for (let pressAt = 0.9; pressAt >= 0.3; pressAt -= 0.05) {
        const swing = pressWhenAt(incoming(-0.75, 0.45, 50), action, pressAt);
        if (swing.took < windupFor(WINDUP[action]) - 1e-9) grades.add(swing.grade);
      }
    }
    expect(grades.size).toBeGreaterThan(0);
    expect(grades.has("perfect")).toBe(false);
  });

  it("leaves a press in good time alone: it is played with the button's full wind-up", () => {
    const swing = pressWhenAt(incoming(-0.75, 0.45, 50), "clear", 1.6);
    expect(swing.took).toBeCloseTo(windupFor(WINDUP.clear), 6);
  });

  it("cannot bring back a shuttle that is all but down", () => {
    expect(pressWhenAt(incoming(-0.75, 0.45, 50), "drive", 0.2).grade).toBe("miss");
  });

  it("is not thrown after: a shuttle out of reach is not dived for in the time a flick takes", () => {
    // Two metres to the side: a press in good time is a dive, one this late is a swing at nothing.
    const early = pressWhenAt(incoming(-0.75, 1.9, 50), "clear", 1.5);
    expect(early.dived).toBe(true);
    const late = pressWhenAt(incoming(-0.75, 1.9, 50), "clear", 0.5);
    expect(late.dived).toBe(false);
    expect(late.grade).toBe("miss");
  });

  it("keeps the ring lit for it: a held press is given while the flick can still get there", () => {
    const w = incoming(-0.75, 0.45, 50);
    while (!(w.shuttle.vel.y < 0 && w.shuttle.pos.y <= 0.6)) stepWorld(w, { A: NO_INPUT, B: NO_INPUT });
    expect(pressPlan(w, "A", "smash")).not.toBeNull();
    expect(pressPlan(w, "A", "smash")!).toBeLessThanOrEqual(2 * DT);
  });
});

describe("a shuttle that drops just behind the body", () => {
  // Twice in that play test a drive or a smash pressed under a steep shuttle swung sideways through air: by the
  // time the racket came through, the shuttle was at shoulder height behind the feet, where no stroke reached.
  it.each(["drive", "smash"] as const)("is taken late, beside the body, whenever %s is pressed", (action) => {
    for (const elevation of [55, 65]) {
      for (const behind of [0, 0.2, 0.4]) {
        for (const across of [-0.3, 0, 0.3]) {
          for (const pressAt of [2.9, 2.7, 2.5, 2.3, 2.0, 1.7]) {
            const swing = pressWhenAt(incoming(behind, across, elevation), action, pressAt);
            expect(swing.grade, `${elevation}°, ${behind} m behind, ${across} m across, pressed at ${pressAt} m`).not.toBe("miss");
          }
        }
      }
    }
  });

  it("is a save: struck behind the feet it is never 'Chuẩn', and in front of them the best grade is still to be had", () => {
    const grades = (behind: number) => {
      const seen = new Set<Grade>();
      for (let pressAt = 2.6; pressAt >= 1.2; pressAt -= 0.05) seen.add(pressWhenAt(incoming(behind, 0.5, 60), "drive", pressAt).grade);
      return seen;
    };
    expect(grades(0.3).has("perfect")).toBe(false);
    expect(grades(0.3).has("good")).toBe(true);
    expect(grades(-0.45).has("perfect")).toBe(true);
  });

  it("is still out of reach a long step behind", () => {
    expect(pressWhenAt(incoming(1.6, 0, 55), "drive", 1.5).grade).toBe("miss");
  });
});
