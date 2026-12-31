import { describe, expect, it } from "vitest";
import { PATH_DT, predictFlight, sampleFlight, solveLaunch } from "../src/sim/ballistics";
import { mishitPace, resolveShot, shotTarget } from "../src/sim/contact";
import { makeRng } from "../src/sim/rng";
import { SHOTS, type ShotType } from "../src/sim/shots";
import { DT, newShuttle, stepShuttle } from "../src/sim/shuttle";
import { v3, type Vec3 } from "../src/sim/vec";

/** A typical contact point on the +z half for each shot; targets are on the -z half. */
const CONTACT: Record<ShotType, Vec3> = {
  clear: v3(0.3, 2.45, 5.2),
  lift: v3(0.4, 0.5, 2.0),
  drop: v3(-0.3, 2.45, 5.0),
  net: v3(0.5, 0.7, 0.9),
  smash: v3(0, 2.6, 4.0),
  drive: v3(0.6, 1.4, 3.0),
  serveHigh: v3(0.7, 1.1, 2.5),
  serveShort: v3(0.7, 1.1, 2.5),
};

const launch = (shot: ShotType, x = -0.8) => {
  const from = CONTACT[shot];
  const target = v3(x, 0, -SHOTS[shot].depth);
  const vel = solveLaunch(from, target, SHOTS[shot].launch);
  return { from, target, vel, flight: predictFlight(from, vel) };
};

describe("launch solver", () => {
  it.each(Object.keys(SHOTS) as ShotType[])("lands the %s on its target through the real physics step", (shot) => {
    const { from, target, vel } = launch(shot);
    const s = newShuttle(from);
    s.vel = { ...vel };
    s.state = "flying";
    while (s.state === "flying") stepShuttle(s, DT);
    expect(Math.hypot(s.pos.x - target.x, s.pos.z - target.z)).toBeLessThan(0.08);
    expect(s.touchedNet).toBe(false);
  });

  it("makes the clear high and deep, dropping steeply at the end", () => {
    const { flight } = launch("clear");
    expect(flight.peak).toBeGreaterThanOrEqual(4.5);
    expect(-flight.landing.z).toBeGreaterThanOrEqual(5.5);
    const a = flight.path[flight.path.length - 4]!;
    const b = flight.path[flight.path.length - 2]!;
    const descent = Math.atan2(a.y - b.y, Math.hypot(a.x - b.x, a.z - b.z)) * (180 / Math.PI);
    expect(descent).toBeGreaterThan(60);
  });

  it("makes the drop short and low over the tape", () => {
    const { flight } = launch("drop");
    expect(-flight.landing.z).toBeLessThanOrEqual(2.6);
    expect(flight.netClearance).not.toBeNull();
    expect(flight.netClearance!).toBeGreaterThanOrEqual(0.15);
    expect(flight.netClearance!).toBeLessThanOrEqual(0.6);
  });

  it("makes the smash fast and downward", () => {
    const { vel, flight } = launch("smash");
    expect(Math.hypot(vel.x, vel.y, vel.z)).toBeGreaterThanOrEqual(40);
    expect(vel.y).toBeLessThan(0);
    expect(flight.time).toBeLessThan(0.6);
    expect(flight.netClearance!).toBeGreaterThan(0);
  });

  it("makes the drive flat and quick: at racket height in the opponent's mid-court within half a second", () => {
    const { from, flight } = launch("drive");
    expect(flight.peak - from.y).toBeLessThanOrEqual(0.5);
    const i = flight.path.findIndex((p) => p.z < -3);
    expect(i * PATH_DT).toBeLessThan(0.55);
    expect(flight.path[i]!.y).toBeGreaterThan(0.9);
    expect(flight.path[i]!.y).toBeLessThan(2.0);
  });

  it("keeps the net shot tight and sends the lift to the back", () => {
    expect(-launch("net").flight.landing.z).toBeLessThanOrEqual(1.2);
    expect(-launch("lift").flight.landing.z).toBeGreaterThanOrEqual(5.5);
  });

  it("gives the six shots clearly different flights", () => {
    const time = (s: ShotType) => launch(s).flight.time;
    expect(time("clear")).toBeGreaterThan(time("drop"));
    expect(time("drop")).toBeGreaterThan(time("smash"));
    expect(launch("clear").flight.peak).toBeGreaterThan(launch("drive").flight.peak + 2);
  });

  // "Press Ngang and it is a drive": wherever it is struck from, it goes over low and quick, and is no lob.
  describe("a lift", () => {
    const lift = (depth: number, height = 0.5) => {
      const at = v3(0.2, height, depth);
      const vel = solveLaunch(at, v3(0, 0, -SHOTS.lift.depth), SHOTS.lift.launch);
      return predictFlight(at, vel);
    };

    it("does not hang: from anywhere on court it is down again in about two and a half seconds", () => {
      // Struck at one steep angle from everywhere, a lift from the back line went 11 to 12 m up and took over three
      // seconds to come down, and every rally stopped to wait for it.
      for (const depth of [0.6, 1.5, 3, 4.5, 5.5, 6.5]) {
        const flight = lift(depth);
        expect(flight.time, `${depth} m back`).toBeLessThan(2.5);
        expect(flight.peak, `${depth} m back`).toBeLessThan(8);
      }
    });

    it("is still a lift: over the head of anyone at the net, and down in the back of the court", () => {
      // From a metre and a half back; nearer the net than that it may have to come down shorter (below).
      for (const depth of [1.5, 3, 4.5, 5.5, 6.5]) {
        const flight = lift(depth);
        expect(flight.peak, `${depth} m back`).toBeGreaterThan(4.5);
        expect(-flight.landing.z, `${depth} m back`).toBeGreaterThan(5.3);
        expect(-flight.landing.z, `${depth} m back`).toBeLessThan(6.7);
        // Out of reach of a jump as it passes the service line on the far side.
        const overFront = flight.path.find((p) => p.z <= -2)!;
        expect(overFront.y, `${depth} m back`).toBeGreaterThan(3.4);
      }
    });

    it("dug out from right under the tape gets over it without going to the roof: it comes down shorter instead", () => {
      // Steeper at the same depth, it left the racket at 140 m/s, went 14 m up and hung for three and a half seconds.
      for (const depth of [0.2, 0.35, 0.6, 0.9]) {
        for (const height of [0.15, 0.3, 0.6, 0.9]) {
          const at = v3(0.2, height, depth);
          const vel = solveLaunch(at, v3(0, 0, -SHOTS.lift.depth), SHOTS.lift.launch);
          const flight = predictFlight(at, vel);
          const where = `${height} m high, ${depth} m back`;
          expect(Math.hypot(vel.x, vel.y, vel.z), where).toBeLessThan(45);
          expect(flight.time, where).toBeLessThan(2.6);
          expect(flight.peak, where).toBeLessThan(8);
          expect(flight.netClearance!, where).toBeGreaterThanOrEqual(0.15);
          expect(-flight.landing.z, where).toBeGreaterThan(0.5);
          expect(-flight.landing.z, where).toBeLessThan(6.7);
        }
      }
    });

    it("is steepest from under the net, where it has least room to climb, and gets over the tape from there", () => {
      const angle = (depth: number) => {
        const at = v3(0.2, 0.3, depth);
        const vel = solveLaunch(at, v3(0, 0, -SHOTS.lift.depth), SHOTS.lift.launch);
        return { deg: (Math.atan2(vel.y, Math.hypot(vel.x, vel.z)) * 180) / Math.PI, over: predictFlight(at, vel).netClearance };
      };
      expect(angle(1.2).deg).toBeGreaterThan(angle(4).deg + 5);
      expect(angle(4).deg).toBeGreaterThan(angle(6.5).deg + 2);
      // Half a metre from the net and a foot off the floor, the usual angle would put it into the tape.
      for (const depth of [0.35, 0.5, 0.8]) expect(angle(depth).over!, `${depth} m back`).toBeGreaterThanOrEqual(0.15);
      expect(angle(0.35).deg).toBeGreaterThan(angle(1.2).deg);
    });
  });

  describe("a drive from anywhere on court", () => {
    const heights = [0.3, 0.6, 1.0, 1.4, 1.8, 2.3, 2.8];
    // From as near the net as a player can stand to the back line.
    const depths = [0.35, 0.5, 0.8, 1.2, 3, 5, 6.5, 7.5, 7.9];
    const aims = [-1, 0, 1].flatMap((right) => [-1, 0, 1].map((forward) => ({ right, forward })));
    // Aimed as the match aims it, with no scatter.
    const fly = (shot: ShotType, at: Vec3, aim = { right: 0, forward: 0 }) => {
      const target = shotTarget(shot, 1, at, aim, "perfect", () => 0.5);
      const vel = solveLaunch(at, target, SHOTS[shot].launch);
      return { target, speed: Math.hypot(vel.x, vel.y, vel.z), flight: predictFlight(at, vel) };
    };
    /** Every drive: each height and depth, from the middle and from a side line, with each direction held. */
    const everyDrive = (check: (drive: ReturnType<typeof fly>, at: Vec3, where: string) => void) => {
      for (const h of heights) {
        for (const d of depths) {
          for (const x of [0.2, -2.4]) {
            for (const aim of aims) check(fly("drive", v3(x, h, d), aim), v3(x, h, d), `from ${h} m high, ${d} m back, x ${x}, held ${aim.right},${aim.forward}`);
          }
        }
      }
    };

    it("clears the tape and comes down in court", () => {
      everyDrive(({ flight }, _at, where) => {
        expect(flight.netClearance!, where).toBeGreaterThanOrEqual(0.09);
        expect(-flight.landing.z, where).toBeGreaterThan(0.9);
        expect(-flight.landing.z, where).toBeLessThan(6.7);
        expect(Math.abs(flight.landing.x), where).toBeLessThan(2.59);
      });
    });

    it("is never a lob: it stays about a racket's length above where it was struck, or about head height if struck low", () => {
      everyDrive(({ flight }, at, where) => expect(flight.peak, where).toBeLessThanOrEqual(Math.max(at.y + 0.6, 2.9)));
    });

    it("stays far under a lift from the same spot, and is in the air a much shorter time", () => {
      for (const h of heights) {
        for (const d of [1.2, 3, 5, 6.5]) {
          const drive = fly("drive", v3(0.2, h, d)).flight;
          const lift = fly("lift", v3(0.2, h, d)).flight;
          expect(lift.peak - drive.peak, `from ${h} m high, ${d} m back`).toBeGreaterThan(2);
          expect(drive.time, `from ${h} m high, ${d} m back`).toBeLessThan(lift.time * 0.75);
        }
      }
    });

    it("is flat over the net from the middle and the back of the court, where it used to float", () => {
      everyDrive(({ flight }, at, where) => {
        if (at.z >= 3 && at.y >= 1 && at.y <= 1.8) expect(flight.netClearance!, where).toBeLessThan(1);
      });
    });

    it("has a top pace under a smash's, and keeps its ordinary pace when struck from above the tape near the net", () => {
      const smash = SHOTS.smash.launch;
      everyDrive(({ speed }, _at, where) => {
        expect(speed, where).toBeLessThanOrEqual(44 + 1e-6);
        expect(speed, where).toBeLessThan(smash.mode === "speed" ? smash.speed : 0);
      });
      // Struck downwards it is as flat as it can be: more pace would make a smash of it.
      for (const h of [2.3, 2.8]) expect(fly("drive", v3(0.2, h, 1.2)).speed).toBeLessThanOrEqual(34 + 1e-6);
    });
  });

  it("gives a soft shot the lowest of its arcs that clears the tape: the one two degrees flatter does not", () => {
    for (const shot of ["drop", "net", "serveShort"] as const) {
      const spec = SHOTS[shot].launch;
      if (spec.mode !== "flat") throw new Error(`${shot} is not a soft shot`);
      for (const from of [v3(0, 2.6, 6), v3(1.5, 1.2, 1), v3(-2, 0.6, 0.7), v3(0.3, 1.05, 2.4), v3(0, 2.2, 3.5)]) {
        const target = v3(0.4, 0, -SHOTS[shot].depth);
        const vel = solveLaunch(from, target, spec);
        const where = `${shot} from ${from.y} m high, ${from.z} m back`;
        expect(predictFlight(from, vel).netClearance!, where).toBeGreaterThanOrEqual(spec.margin);
        const arc = Math.round((Math.atan2(vel.y, Math.hypot(vel.x, vel.z)) * 180) / Math.PI);
        const flatter = solveLaunch(from, target, { mode: "angle", elevationDeg: arc - 2 });
        const crossed = predictFlight(from, flatter).netClearance;
        expect(crossed !== null && crossed < spec.margin, where).toBe(true);
      }
    }
  });

  it("lets most mistimed drops over the net: a soft shot is not robbed of the little pace it has", () => {
    // Every drop and net shot on a grid of contact points, aimed and scattered as a late one is.
    const over = (pace: (roll: number) => number) => {
      const rng = makeRng(7);
      let crossed = 0;
      let all = 0;
      for (const y of [0.2, 0.5, 0.9, 1.4, 2.0, 2.5, 2.9]) {
        for (const z of [0.6, 1.2, 2, 3, 4.5, 6, 7.3]) {
          for (const x of [-1.5, 0.5]) {
            const at = v3(x, y, z);
            const shot = resolveShot("drop", y, z);
            const vel = solveLaunch(at, shotTarget(shot, 1, at, { right: 0, forward: 0 }, "late", rng), SHOTS[shot].launch);
            const k = pace(rng());
            all += 1;
            if (predictFlight(at, v3(vel.x * k, vel.y * k, vel.z * k)).landing.z < 0) crossed += 1;
          }
        }
      }
      return crossed / all;
    };
    expect(over((roll) => mishitPace(true, roll))).toBeGreaterThan(0.85);
    // With what a hard shot loses, the same drops are thrown away: this is why the two differ.
    expect(over((roll) => mishitPace(false, roll))).toBeLessThan(0.7);
  });

  it("takes pace off a hard shot struck from too low, so it still clears the tape and finds its spot", () => {
    const from = v3(0, 1.0, 5.5);
    const target = v3(0, 0, -3);
    const vel = solveLaunch(from, target, SHOTS.smash.launch);
    const flight = predictFlight(from, vel);
    expect(flight.netClearance!).toBeGreaterThanOrEqual(0.1);
    expect(Math.hypot(vel.x, vel.y, vel.z)).toBeLessThan(40);
    expect(Math.abs(flight.landing.z - target.z)).toBeLessThan(0.1);
  });

  it("samples a flight between its stored points and holds the landing point afterwards", () => {
    const { from, flight } = launch("clear");
    expect(sampleFlight(flight, 0)).toEqual(from);
    expect(sampleFlight(flight, flight.time + 1)).toEqual(flight.landing);
    const mid = sampleFlight(flight, flight.time / 2);
    expect(mid.y).toBeGreaterThan(2);
  });
});
