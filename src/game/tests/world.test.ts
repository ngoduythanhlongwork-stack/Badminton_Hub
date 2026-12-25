import { describe, expect, it } from "vitest";
import { idealPoint } from "../src/sim/contact";
import { inServiceCourt } from "../src/sim/court";
import { NO_INPUT, type Action, type PlayerInput } from "../src/sim/player";
import { FORMATS } from "../src/sim/rules";
import { DT } from "../src/sim/shuttle";
import { createWorld, pressWouldConnect, shuttleAt, stepWorld, swingWouldReach, WINDUP, type World, type WorldEvent } from "../src/sim/world";

const press = (action: Action, right = 0, forward = 0): PlayerInput => ({ right, forward, action });
const idle = { A: NO_INPUT, B: NO_INPUT };

/** Steps until `stop` says so; returns every event seen. */
function run(w: World, stop: (e: WorldEvent[]) => boolean, limit = 12): WorldEvent[] {
  const all: WorldEvent[] = [];
  for (let t = 0; t < limit; t += DT) {
    const e = stepWorld(w, idle);
    all.push(...e);
    if (stop(e)) break;
  }
  return all;
}
const has = (type: WorldEvent["type"]) => (e: WorldEvent[]) => e.some((x) => x.type === type);

const served = (seed = 1, action: Action = "clear") => {
  const w = createWorld({ format: FORMATS.quick, seed, firstServer: "A" });
  stepWorld(w, { A: press(action), B: NO_INPUT });
  run(w, has("hit"));
  return w;
};

describe("serving", () => {
  it("waits for the server: the receiver's buttons do nothing", () => {
    const w = createWorld({ format: FORMATS.quick, seed: 1, firstServer: "A" });
    const events = stepWorld(w, { A: NO_INPUT, B: press("smash") });
    expect(events).toEqual([]);
    expect(w.phase).toBe("serve");
    expect(w.shuttle.state).toBe("held");
  });

  it("keeps both players still until the shuttle is struck", () => {
    const w = createWorld({ format: FORMATS.quick, seed: 1, firstServer: "A" });
    const before = { ...w.players.B.pos };
    for (let i = 0; i < 30; i += 1) stepWorld(w, { A: NO_INPUT, B: { right: 1, forward: 1, action: null } });
    expect(w.players.B.pos).toEqual(before);
  });

  it("puts a high serve into the diagonal service court, and an unreturned serve scores", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const w = createWorld({ format: FORMATS.quick, seed, firstServer: "A" });
      const first = stepWorld(w, { A: press("clear"), B: NO_INPUT });
      expect(first).toEqual([{ type: "swing", side: "A", action: "clear" }]);
      const events = run(w, has("point"));
      const hit = events.find((e) => e.type === "hit");
      expect(hit).toMatchObject({ side: "A", shot: "serveHigh" });
      const landed = events.find((e) => e.type === "landed");
      expect(landed).toMatchObject({ inCourt: true });
      if (landed?.type === "landed") expect(inServiceCourt(landed.at.x, landed.at.z, -1, "right")).toBe(true);
      expect(events.find((e) => e.type === "point")).toEqual({ type: "point", to: "A", reason: "in" });
      expect(w.score.points).toEqual({ A: 1, B: 0 });
    }
  });

  it("serves short with the drop button", () => {
    const w = createWorld({ format: FORMATS.quick, seed: 1, firstServer: "A" });
    stepWorld(w, { A: press("drop"), B: NO_INPUT });
    const events = run(w, has("point"));
    expect(events.find((e) => e.type === "hit")).toMatchObject({ shot: "serveShort" });
    const landed = events.find((e) => e.type === "landed");
    if (landed?.type !== "landed") throw new Error("no landing");
    expect(-landed.at.z).toBeLessThan(3.2);
    expect(landed.inCourt).toBe(true);
  });

  it("restarts from the correct court with the rally winner serving", () => {
    const w = served();
    run(w, has("point"));
    expect(w.phase).toBe("point");
    run(w, () => w.phase === "serve", 3);
    expect(w.phase).toBe("serve");
    expect(w.score.server).toBe("A");
    // One point is odd: the server stands in their left court, which is -x from the +z end.
    expect(w.players.A.pos.x).toBeLessThan(0);
    expect(w.players.B.pos.x).toBeGreaterThan(0);
    expect(w.shuttle.state).toBe("held");
  });
});

describe("hitting", () => {
  it("cannot hit the shuttle twice in a row", () => {
    // A shuttle that clips the tape can drop back on the hitter's own side, well within reach. It is still theirs
    // to leave: one touch per side. Here B's serve is in A's reach, but the match is told A was the last to hit it.
    const w = createWorld({ format: FORMATS.quick, seed: 3, firstServer: "B" });
    stepWorld(w, { A: NO_INPUT, B: press("clear") });
    run(w, has("hit"));
    const land = w.flight!.landing;
    w.players.A.pos = { x: land.x, y: 0, z: land.z };
    run(w, () => swingWouldReach(w, "A", "clear"));
    w.lastHitter = "A";
    const before = { ...w.shuttle.vel };
    const events = [...stepWorld(w, { A: press("clear"), B: NO_INPUT }), ...run(w, (e) => e.some((x) => x.type === "miss" || x.type === "hit"), 1)];
    expect(events.some((e) => e.type === "miss" && e.side === "A")).toBe(true);
    expect(events.some((e) => e.type === "hit")).toBe(false);
    expect(Math.sign(w.shuttle.vel.z)).toBe(Math.sign(before.z));
  });

  it("cannot reach over the net: a swing at a shuttle on the other half is a miss and changes nothing", () => {
    const a = served(3);
    const b = served(3);
    run(a, () => a.shuttle.pos.z < -1, 3);
    run(b, () => b.shuttle.pos.z < -1, 3);
    const events = [...stepWorld(a, { A: press("drive"), B: NO_INPUT }), ...run(a, has("miss"), 1)];
    stepWorld(b, idle);
    run(b, () => b.time >= a.time, 1);
    expect(events.some((e) => e.type === "miss")).toBe(true);
    expect(a.shuttle.pos).toEqual(b.shuttle.pos);
  });

  it("returns the serve when the receiver stands right and times the swing", () => {
    const w = served(2);
    // When does the serve come down to overhead height on B's half?
    let t = w.time;
    while (!(shuttleAt(w, t).z < 0 && shuttleAt(w, t).y <= 2.45 && shuttleAt(w, t + DT).y < shuttleAt(w, t).y)) t += DT;
    const meet = shuttleAt(w, t);
    const offset = idealPoint({ x: 0, y: 0, z: 0 }, -1, "overhead", "fore");
    w.players.B.pos = { x: meet.x - offset.x, y: 0, z: meet.z - offset.z };

    const events: WorldEvent[] = [];
    while (w.time < t - WINDUP.clear - DT / 2) events.push(...stepWorld(w, idle));
    events.push(...stepWorld(w, { A: NO_INPUT, B: press("clear", 0, 0) }));
    events.push(...run(w, has("point")));

    const hit = events.find((e) => e.type === "hit" && e.side === "B");
    expect(hit).toMatchObject({ shot: "clear", grade: "perfect" });
    const landed = events.find((e) => e.type === "landed");
    expect(landed).toMatchObject({ inCourt: true });
    if (landed?.type === "landed") expect(landed.at.z).toBeGreaterThan(4.5);
    expect(w.score.points).toEqual({ A: 0, B: 1 });
    expect(w.score.server).toBe("B");
  });

  it("gives the point to the receiver when a rally shot comes down past the lines", () => {
    // The doubles alley and the strip behind the baseline are part of the painted court but out in singles.
    for (const [x, z] of [[2.8, -3], [0, -6.9], [-2.75, -6]] as const) {
      const w = served(2);
      w.rallyHits = 2;
      w.shuttle.pos = { x, y: 0.4, z };
      w.shuttle.vel = { x: 0, y: -2, z: 0 };
      const events = run(w, has("point"));
      expect(events.find((e) => e.type === "point"), `${x}, ${z}`).toEqual({ type: "point", to: "B", reason: "out" });
    }
    const w = served(2);
    w.rallyHits = 2;
    w.shuttle.pos = { x: 2.55, y: 0.4, z: -6.65 };
    w.shuttle.vel = { x: 0, y: -2, z: 0 };
    expect(run(w, has("point")).find((e) => e.type === "point")).toEqual({ type: "point", to: "A", reason: "in" });
  });

  it("calls a swing a miss if the shuttle lands before the racket comes through", () => {
    // Without this the player who swung too late would get no word about it, only the point against them.
    const w = createWorld({ format: FORMATS.quick, seed: 3, firstServer: "B" });
    stepWorld(w, { A: NO_INPUT, B: press("clear") });
    run(w, has("hit"));
    run(w, () => w.shuttle.pos.y < 0.12 && w.shuttle.vel.y < 0);
    const events = [...stepWorld(w, { A: press("smash"), B: NO_INPUT }), ...run(w, has("point"), 1)];
    const order = events.map((e) => e.type);
    expect(order).toContain("miss");
    expect(order.indexOf("miss")).toBeLessThan(order.indexOf("point"));
    expect(w.players.A.stroke?.grade ?? "miss").toBe("miss");
  });

  it("knows exactly where the shuttle is: the predicted path and the shuttle never part", () => {
    // Strokes, the AI and the cue all read the path. A path one step behind the shuttle skews every timing grade.
    const w = served(4);
    let worst = 0;
    for (let i = 0; i < 400 && w.phase === "rally"; i += 1) {
      stepWorld(w, idle);
      if (w.shuttle.state === "flying") worst = Math.max(worst, Math.hypot(...(["x", "y", "z"] as const).map((k) => shuttleAt(w, w.time)[k] - w.shuttle.pos[k])));
    }
    // The path is stored as samples and read between them, which costs millimetres. A step behind would be 5 cm or more.
    expect(worst).toBeLessThan(0.02);
  });

  it("gives the point to the other side when a serve lands outside the service court", () => {
    const w = served(2);
    w.shuttle.vel.x = 12; // push the serve wide of the court
    const events = run(w, has("point"));
    expect(events.find((e) => e.type === "point")).toEqual({ type: "point", to: "B", reason: "serviceFault" });
  });

  it("gives the point to the other side when a shot dies in the net", () => {
    const w = served(2);
    w.shuttle.pos = { x: 0, y: 1.0, z: 1.5 };
    w.shuttle.vel = { x: 0, y: 0, z: -15 };
    const events = run(w, has("point"));
    expect(events.some((e) => e.type === "net")).toBe(true);
    expect(events.find((e) => e.type === "point")).toEqual({ type: "point", to: "B", reason: "net" });
  });

  it("stops for good when the match is won", () => {
    const w = createWorld({ format: FORMATS.quick, seed: 1, firstServer: "A" });
    w.score = { ...w.score, points: { A: 10, B: 3 } };
    stepWorld(w, { A: press("clear"), B: NO_INPUT });
    const events = run(w, () => w.phase === "over", 12);
    expect(events.some((e) => e.type === "matchOver" && e.winner === "A")).toBe(true);
    expect(w.phase).toBe("over");
    const t = w.time;
    expect(stepWorld(w, { A: press("clear"), B: NO_INPUT })).toEqual([]);
    expect(w.time).toBe(t);
  });
});

describe("the press-now cue", () => {
  /** B serves high; the receiver is put `offset` metres from where it will come down. */
  const incoming = (offset: number) => {
    const w = createWorld({ format: FORMATS.quick, seed: 3, firstServer: "B" });
    stepWorld(w, { A: NO_INPUT, B: press("clear") });
    run(w, has("hit"));
    const land = w.flight!.landing;
    w.players.A.pos = { x: land.x + offset, y: 0, z: land.z };
    return w;
  };
  const ACTIONS = ["clear", "drop", "smash", "drive"] as const;

  it.each(ACTIONS)("says yes for %s on exactly the steps where a press would connect", (action) => {
    // The cue is a promise. Each button has its own wind-up, so each is checked on every step of the flight
    // against what the match does with a press on the very next step.
    let lit = 0;
    for (let k = 0; ; k += 1) {
      const w = incoming(0);
      for (let i = 0; i < k; i += 1) stepWorld(w, idle);
      if (w.phase !== "rally") break;
      const promised = swingWouldReach(w, "A", action);
      const events = [...stepWorld(w, { A: press(action), B: NO_INPUT }), ...run(w, (e) => e.some((x) => x.type === "hit" || x.type === "miss" || x.type === "point"), 1)];
      const connected = events.some((e) => e.type === "hit" && e.side === "A");
      expect(promised, `step ${k}`).toBe(connected);
      if (promised) lit += 1;
    }
    expect(lit).toBeGreaterThan(10);
  });

  it("lights the ring a reaction time before every button could reach, and keeps it lit while they can", () => {
    const w = incoming(0);
    let lit = 0;
    let reach = 0;
    let wentOut = false;
    for (let t = 0; t < 6 && w.phase === "rally"; t += DT) {
      stepWorld(w, idle);
      const all = ACTIONS.every((a) => swingWouldReach(w, "A", a));
      const ring = pressWouldConnect(w, "A");
      // Whenever a press taken as it is would connect, the ring is lit; and it lights once, not on and off.
      if (all) expect(ring).toBe(true);
      if (lit > 0 && !ring) wentOut = true;
      if (wentOut) expect(ring).toBe(false);
      if (all) reach += 1;
      if (ring) lit += 1;
    }
    expect(reach).toBeGreaterThan(10);
    // The head start, in steps.
    expect(lit - reach).toBeGreaterThanOrEqual(Math.round(0.15 / DT));
    expect(lit - reach).toBeLessThanOrEqual(Math.round(0.2 / DT) + 1);
  });

  it("stays off for the player who just hit, for a shuttle out of reach, and once a swing has started", () => {
    const far = incoming(3);
    const near = incoming(0);
    expect(pressWouldConnect(near, "B")).toBe(false);
    let everLit = false;
    for (let t = 0; t < 6 && far.phase === "rally"; t += DT) {
      stepWorld(far, idle);
      everLit ||= pressWouldConnect(far, "A") || ACTIONS.some((a) => swingWouldReach(far, "A", a));
    }
    expect(everLit).toBe(false);
    run(near, () => pressWouldConnect(near, "A"));
    expect(pressWouldConnect(near, "A")).toBe(true);
    stepWorld(near, { A: press("clear"), B: NO_INPUT });
    expect(pressWouldConnect(near, "A")).toBe(false);
  });
});
