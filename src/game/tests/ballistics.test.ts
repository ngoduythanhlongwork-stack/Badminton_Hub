import { describe, expect, it } from "vitest";
import { PATH_DT, predictFlight, sampleFlight, solveLaunch } from "../src/sim/ballistics";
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
