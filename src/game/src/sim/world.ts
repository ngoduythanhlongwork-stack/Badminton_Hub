import { predictFlight, sampleFlight, solveLaunch, type Flight, type LaunchSpec } from "./ballistics";
import {
  DIVE,
  diveTo,
  familyFor,
  handFor,
  idealPoint,
  judgeContact,
  JUMP,
  liftFor,
  MAX_CONTACT_HEIGHT,
  mishitPace,
  REACH,
  resolveShot,
  shotTarget,
  takenBehind,
  type Judgement,
} from "./contact";
import { COURT, inServiceCourt, inSinglesCourt, other, type End, type Side } from "./court";
import { BOUNDS, newPlayer, NO_INPUT, stepPlayer, type Action, type Grade, type Player, type PlayerInput, type Stroke } from "./player";
import { makeRng, type Rng } from "./rng";
import { awardPoint, newScore, serviceCourt, type MatchFormat, type Score } from "./rules";
import { SHOTS, type ShotType } from "./shots";
import { DT, newShuttle, stepShuttle, type Shuttle } from "./shuttle";
import { dist, distXZ, type Vec3 } from "./vec";

export type Phase = "serve" | "rally" | "point" | "over";
export type PointReason = "in" | "out" | "net" | "serviceFault";

export type WorldEvent =
  | { type: "swing"; side: Side; action: Action }
  | { type: "hit"; side: Side; shot: ShotType; grade: Grade; speed: number; at: Vec3 }
  | { type: "miss"; side: Side }
  | { type: "net" }
  | { type: "landed"; at: Vec3; inCourt: boolean }
  | { type: "point"; to: Side; reason: PointReason }
  | { type: "gameOver"; winner: Side }
  | { type: "matchOver"; winner: Side };

export interface World {
  time: number;
  phase: Phase;
  phaseSince: number;
  phaseUntil: number;
  players: Record<Side, Player>;
  shuttle: Shuttle;
  score: Score;
  lastHitter: Side | null;
  /** The shot the shuttle is flying from, or came down from. */
  lastShot: ShotType | null;
  /** Hits in the current rally, the serve included. */
  rallyHits: number;
  /** The shuttle's whole flight from its last hit, and when that flight began. */
  flight: Flight | null;
  flightStart: number;
  /** Which half each player stands on. It follows the score at the next serve, not in the middle of a point. */
  ends: Record<Side, End>;
  rng: Rng;
}

/** Seconds between the button and the racket coming through. */
export const WINDUP: Record<Action, number> = { clear: 0.15, drop: 0.13, smash: 0.19, drive: 0.1 };
/**
 * A wind-up as the match plays it: the racket comes through on a step, so a length that is not a whole number of
 * steps runs to the next one. The stroke, the cue and the drawn swing all use this, so they agree to the step.
 */
export const windupFor = (seconds: number): number => Math.ceil(seconds / DT - 1e-6) * DT;
export const SERVE_WINDUP = 0.35;
const MISS_RECOVERY = 0.3;
export const POINT_PAUSE = 1.6;
/** A full-stretch reach costs a moment before the feet can move again. */
const LUNGE_FROM = 1.1;
const LUNGE_LOCK = 0.22;
const SIDES: Side[] = ["A", "B"];

/**
 * A press that comes late at a low shuttle is not thrown away on a full wind-up that would arrive after the shuttle
 * is on the floor: the racket is flicked under it instead, with as little as `windup` seconds of swing, while the
 * shuttle is still `floor` metres up. Measured in play, seven misses in ten were presses at a shuttle already below
 * 0.8 m. A flick is a save: never better than "Tốt", and too quick to throw the body after.
 */
export const FLICK = { windup: 0.05, floor: 0.08 } as const;

/**
 * When the racket comes through for a press of `action` taken up at `start`: one wind-up later, or sooner if by
 * then the shuttle would be on the floor and a flick can still get under it.
 */
function strikeAt(w: World, side: Side, action: Action, start: number): { hitAt: number; flick: boolean } {
  const full = start + windupFor(WINDUP[action]);
  if (w.phase !== "rally" || !w.flight || w.shuttle.state !== "flying" || w.lastHitter === side) return { hitAt: full, flick: false };
  const meet = shuttleAt(w, full);
  // Only a shuttle coming down on this player's own side is flicked at.
  if (meet.y >= FLICK.floor || meet.z * courtEnd(w, side) <= 0) return { hitAt: full, flick: false };
  for (let t = full - DT; t >= start + FLICK.windup - 1e-9; t -= DT) {
    if (shuttleAt(w, t).y >= FLICK.floor) return { hitAt: t, flick: true };
  }
  return { hitAt: full, flick: false };
}

/** Which half each player stands on now; they change ends after every game. */
export const courtEnd = (w: World, side: Side): End => w.ends[side];

/** Where the shuttle is, was or will be at an absolute time, along its current flight. */
export const shuttleAt = (w: World, t: number): Vec3 => (w.flight ? sampleFlight(w.flight, t - w.flightStart) : w.shuttle.pos);

/**
 * Would a press of `action` given now meet the shuttle? "Now" is the view a player has between steps, so the press
 * is taken up on the next step and the racket comes through one wind-up after that. The test is the one the stroke
 * itself will make at that moment, a dive at a low shuttle included. It assumes the player stands still through
 * the wind-up; one still running can drift out of reach.
 */
export function swingWouldReach(w: World, side: Side, action: Action, dt: number = DT): boolean {
  const p = w.players[side];
  if (w.phase !== "rally" || !w.flight || w.shuttle.state !== "flying" || w.lastHitter === side || p.stroke) return false;
  const end = courtEnd(w, side);
  const { hitAt, flick } = strikeAt(w, side, action, w.time + dt);
  const meet = shuttleAt(w, hitAt);
  const lift = liftFor(action, meet.y);
  if (meet.z * end <= 0 || meet.y > MAX_CONTACT_HEIGHT + lift || meet.y < 0.05) return false;
  const family = familyFor(meet.y);
  return dist(meet, idealPoint(p.pos, end, family, handFor(p.pos, end, meet), lift, meet)) <= REACH[family] || (!flick && diveTo(p.pos, end, meet) !== null);
}

/** Would a press of `action` given now be a dive: a low shuttle that only a throw of the body can get to? */
export function pressWouldDive(w: World, side: Side, action: Action, dt: number = DT): boolean {
  const p = w.players[side];
  if (w.phase !== "rally" || !w.flight || w.shuttle.state !== "flying" || w.lastHitter === side || p.stroke) return false;
  const end = courtEnd(w, side);
  const { hitAt, flick } = strikeAt(w, side, action, w.time + dt);
  const meet = shuttleAt(w, hitAt);
  return !flick && meet.z * end > 0 && diveTo(p.pos, end, meet) !== null;
}

/** A dive, a flick or a shuttle taken behind the feet is a save, not a winner: however well timed, never better than "Tốt". */
const saved = (judged: Judgement): Judgement => (judged.grade === "perfect" ? { ...judged, grade: "good" } : judged);

const ACTIONS: Action[] = ["clear", "drop", "smash", "drive"];

/**
 * How long before the racket could first reach the shuttle a press may be made and still count. It is about what a
 * person needs to see the ring light and get a finger down: measured in play, a press 200 ms after the old ring,
 * which lit only when the racket could already reach, was a miss three times in ten.
 */
export const EARLY_PRESS = 0.2;

/**
 * What a press of `action` would come to if it were held back for `wait` seconds and then given: the same test the
 * stroke will make when the racket comes through, and where a dive would take the player if it would be one. Null
 * when no stroke could be started then. The player is taken to be at `from` when the racket comes through: where
 * they stand now, unless the caller says otherwise.
 */
function contactAfter(
  w: World,
  side: Side,
  action: Action,
  wait: number,
  from: Vec3 = w.players[side].pos,
): { judged: Judgement; dive: ReturnType<typeof diveTo>; flick: boolean } | null {
  const p = w.players[side];
  // Given after the wait, the press is taken up on the step that follows.
  const start = w.time + wait + DT;
  // The match frees the racket on the first step at or past the end of the stroke; a step later there is no doubt.
  if (p.stroke && start < p.stroke.endsAt + 1e-9) return null;
  const end = courtEnd(w, side);
  const { hitAt, flick } = strikeAt(w, side, action, start);
  const meet = shuttleAt(w, hitAt);
  if (meet.z * end <= 0) return null;
  const family = familyFor(meet.y);
  const hand = handFor(from, end, meet);
  // Out of reach but low: the player will throw themselves at it, and the racket comes through from where they land.
  const dive = flick ? null : diveTo(from, end, meet);
  // High, and asked for as a smash: the player will jump for it.
  const lift = liftFor(action, meet.y);
  const ideal = idealPoint(dive ? { x: dive.x, y: 0, z: dive.z } : from, end, family, hand, lift, meet);
  const judged = judgeContact(ideal, REACH[family], meet, hitAt, (t) => shuttleAt(w, t), MAX_CONTACT_HEIGHT + lift);
  return { judged: dive || flick || takenBehind(from, end, family, meet) ? saved(judged) : judged, dive, flick };
}

const clean = (judged: Judgement): boolean => judged.grade === "perfect" || judged.grade === "good";

/** How much of the wind-up a running player is carried on for; the swing slows the feet (`MOVE.strokeSlow`). */
const CARRY = 0.5;
/** The feet are trusted to get there only if they would at this share of their present speed too. */
const SLOWING = 0.6;

/**
 * Will the feet get the player to a good stroke within `horizon`, if they keep running as they are, and also if
 * they slow down? Unlike the rest of the plan this follows the player along their present speed, because it
 * answers a different question: not when to give the press, but whether it is worth keeping back from a dive.
 */
function feetArrive(w: World, side: Side, action: Action, horizon: number): boolean {
  const p = w.players[side];
  const end = courtEnd(w, side);
  return [1, SLOWING].every((share) => {
    for (let i = 0; i * DT <= horizon + 1e-9; i += 1) {
      const run = (i * DT + CARRY * windupFor(WINDUP[action])) * share;
      const x = Math.max(-BOUNDS.maxAcross, Math.min(BOUNDS.maxAcross, p.pos.x + p.vel.x * run));
      const depth = Math.max(BOUNDS.minDepth, Math.min(BOUNDS.maxDepth, (p.pos.z + p.vel.z * run) * end));
      const at = contactAfter(w, side, action, i * DT, { x, y: 0, z: depth * end });
      if (at && !at.dive && !at.flick && clean(at.judged)) return true;
    }
    return false;
  });
}

/**
 * When to give a press of `action` that the player makes now: in how many seconds, counted in steps, and never
 * more than `horizon`. It is the first moment at which a stroke played on the feet would be a good one. That is
 * the early edge of "Tốt", never "Chuẩn": the best grade still has to be timed by hand. If no moment in the horizon
 * is good, it is the one that comes nearest; if the racket cannot get to the shuttle at all in that time, null.
 *
 * A dive is the last resort, and so is a flick under a shuttle about to land. Where one would save the shuttle
 * before any full stroke on the feet could, the press is kept back from it only while the feet are on their way to
 * a good stroke; otherwise it is given at the first moment the save is good, because a save put off is a save put
 * at risk.
 */
export function pressPlan(w: World, side: Side, action: Action, horizon: number = EARLY_PRESS): number | null {
  if (w.phase !== "rally" || !w.flight || w.shuttle.state !== "flying" || w.lastHitter === side) return null;
  let thrown: number | null = null;
  let onFeet: number | null = null;
  let nearest: number | null = null;
  let off = Infinity;
  for (let i = 0; i * DT <= horizon + 1e-9 && onFeet === null; i += 1) {
    const at = contactAfter(w, side, action, i * DT);
    if (!at || at.judged.grade === "miss") continue;
    if (clean(at.judged)) {
      if (at.dive || at.flick) thrown ??= i * DT;
      else onFeet = i * DT;
    } else if (Math.abs(at.judged.timingError) < off) {
      off = Math.abs(at.judged.timingError);
      nearest = i * DT;
    }
  }
  if (thrown === null) return onFeet ?? nearest;
  // Kept back, the press is looked at again on the next step, with the player where they then are. There has to
  // be a next step within the horizon for that.
  const next = Math.max(DT, thrown);
  if (next > horizon + 1e-9 || !feetArrive(w, side, action, horizon)) return thrown;
  return onFeet ?? next;
}

/**
 * True while a press of any button, made now, would connect. This is what the on-court "press now" ring shows. It
 * lights a reaction time before the racket could reach, because a press made on seeing it is held until it can.
 */
export const pressWouldConnect = (w: World, side: Side): boolean => ACTIONS.every((action) => pressPlan(w, side, action) !== null);

export function createWorld(opts: { format: MatchFormat; seed: number; firstServer?: Side }): World {
  const w: World = {
    time: 0,
    phase: "serve",
    phaseSince: 0,
    phaseUntil: 0,
    players: { A: newPlayer("A"), B: newPlayer("B") },
    shuttle: newShuttle({ x: 0, y: 1, z: 0 }),
    score: newScore(opts.format, opts.firstServer ?? "A"),
    lastHitter: null,
    lastShot: null,
    rallyHits: 0,
    flight: null,
    flightStart: 0,
    ends: { A: 1, B: -1 },
    rng: makeRng(opts.seed),
  };
  setUpServe(w);
  return w;
}

function setUpServe(w: World): void {
  const server = w.score.server;
  const court = serviceCourt(w.score) === "right" ? 1 : -1;
  w.ends = w.score.endsSwapped ? { A: -1, B: 1 } : { A: 1, B: -1 };
  for (const side of SIDES) {
    const p = w.players[side];
    const end = courtEnd(w, side);
    const isServer = side === server;
    p.pos = { x: court * end * (isServer ? 0.7 : 1.2), y: 0, z: end * (isServer ? COURT.shortService + 0.9 : 4.0) };
    p.vel = { x: 0, y: 0, z: 0 };
    p.stroke = null;
    p.lockedUntil = 0;
    p.splitUntil = 0;
  }
  const s = w.players[server];
  const end = courtEnd(w, server);
  // In front of the body, where the free hand can hold it.
  w.shuttle = newShuttle({ x: s.pos.x + 0.1 * end, y: 1.05, z: s.pos.z - 0.4 * end });
  w.lastHitter = null;
  w.lastShot = null;
  w.rallyHits = 0;
  w.flight = null;
  w.phase = "serve";
  w.phaseSince = w.time;
}

function launch(w: World, from: Vec3, target: Vec3, shot: ShotType, grade: Grade, pace = 1): Vec3 {
  let spec: LaunchSpec = SHOTS[shot].launch;
  if (spec.mode === "speed") spec = { ...spec, speed: spec.speed * pace * (grade === "perfect" ? 1.12 : 1) };
  const vel = solveLaunch(from, target, spec);
  if (grade === "early" || grade === "late") {
    // A mistimed shot comes off the frame: nobody checked that it clears the net.
    const k = mishitPace(spec.mode === "flat", w.rng());
    vel.x *= k;
    vel.y *= k;
    vel.z *= k;
  }
  return vel;
}

function sendShuttle(w: World, side: Side, shot: ShotType, vel: Vec3): void {
  const s = w.shuttle;
  s.vel = vel;
  s.state = "flying";
  s.touchedNet = false;
  s.netClearance = null;
  w.lastHitter = side;
  w.lastShot = shot;
  w.rallyHits += 1;
  w.flight = predictFlight(s.pos, s.vel);
  w.flightStart = w.time;
}

function startStroke(w: World, side: Side, action: Action, input: PlayerInput, events: WorldEvent[]): void {
  const p = w.players[side];
  const end = courtEnd(w, side);
  const serve = w.phase === "serve";
  const { hitAt, flick } = serve ? { hitAt: w.time + windupFor(SERVE_WINDUP), flick: false } : strikeAt(w, side, action, w.time);
  const meet = serve ? w.shuttle.pos : shuttleAt(w, hitAt);
  const stroke: Stroke = {
    action,
    serve,
    family: serve ? "under" : familyFor(meet.y),
    hand: serve ? "fore" : handFor(p.pos, end, meet),
    startedAt: w.time,
    hitAt,
    endsAt: hitAt + MISS_RECOVERY,
    resolved: false,
    aim: { right: input.right, forward: input.forward },
    reachFor: { ...meet },
    grade: null,
    dive: null,
    lift: 0,
  };
  if (!serve && w.shuttle.state === "flying" && w.lastHitter !== side && meet.z * end > 0) {
    const to = flick ? null : diveTo(p.pos, end, meet);
    // Thrown so as to arrive as the racket comes through.
    if (to) stroke.dive = { vx: (to.x - p.pos.x) / (hitAt - w.time), vz: (to.z - p.pos.z) / (hitAt - w.time), far: to.far };
    // A dive is for a low shuttle and a jump for a high one, so the two never meet.
    stroke.lift = liftFor(action, meet.y);
  }
  p.stroke = stroke;
  events.push({ type: "swing", side, action });

  // The opponent reads the swing: if they are settled, their split step lands as the shuttle is struck.
  const opp = w.players[other(side)];
  if (!serve && Math.hypot(opp.vel.x, opp.vel.z) < 1.5) opp.splitUntil = hitAt + 0.35;
}

/** A dive comes down: the body slides a little, and the player is on the floor for a moment, racket and feet both. */
function land(p: Player, stroke: Stroke, now: number): void {
  const v = Math.hypot(p.vel.x, p.vel.z);
  if (v > DIVE.slide) {
    p.vel.x *= DIVE.slide / v;
    p.vel.z *= DIVE.slide / v;
  }
  p.lockedUntil = now + DIVE.lock;
  stroke.endsAt = Math.max(stroke.endsAt, p.lockedUntil);
}

function resolveStroke(w: World, side: Side, events: WorldEvent[]): void {
  const p = w.players[side];
  const stroke = p.stroke!;
  const end = courtEnd(w, side);
  stroke.resolved = true;
  const s = w.shuttle;

  if (stroke.serve) {
    const shot: ShotType = stroke.action === "drop" ? "serveShort" : "serveHigh";
    const target = shotTarget(shot, end, s.pos, stroke.aim, "good", w.rng, serviceCourt(w.score));
    const at = { ...s.pos };
    sendShuttle(w, side, shot, launch(w, s.pos, target, shot, "good"));
    stroke.grade = "good";
    stroke.reachFor = at;
    stroke.endsAt = stroke.hitAt + SHOTS[shot].recovery;
    w.phase = "rally";
    w.phaseSince = w.time;
    events.push({ type: "hit", side, shot, grade: "good", speed: Math.hypot(s.vel.x, s.vel.y, s.vel.z), at });
    return;
  }

  const mine = s.state === "flying" && w.lastHitter !== side && s.pos.z * end > 0;
  if (mine) {
    // The shuttle may have been struck since the button was pressed; read it again.
    stroke.family = familyFor(s.pos.y);
    stroke.hand = handFor(p.pos, end, s.pos);
    // The player is in the air already if they jumped; the jump only helps while the shuttle is still up there.
    const lift = stroke.family === "overhead" ? stroke.lift : 0;
    const ideal = idealPoint(p.pos, end, stroke.family, stroke.hand, lift, s.pos);
    const reached = judgeContact(ideal, REACH[stroke.family], s.pos, w.time, (t) => shuttleAt(w, t), MAX_CONTACT_HEIGHT + lift);
    // A flick came through sooner than a full swing of this button would have.
    const flick = stroke.hitAt - stroke.startedAt < windupFor(WINDUP[stroke.action]) - 1e-9;
    const judged = stroke.dive || flick || takenBehind(p.pos, end, stroke.family, s.pos) ? saved(reached) : reached;
    if (stroke.lift > 0) p.lockedUntil = w.time + JUMP.lock;
    if (judged.grade !== "miss") {
      const at = { ...s.pos };
      const shot = resolveShot(stroke.action, at.y, Math.abs(p.pos.z));
      const target = shotTarget(shot, end, at, stroke.aim, judged.grade, w.rng);
      sendShuttle(w, side, shot, launch(w, at, target, shot, judged.grade, lift > 0 && shot === "smash" ? JUMP.pace : 1));
      stroke.grade = judged.grade;
      stroke.reachFor = at;
      stroke.endsAt = stroke.hitAt + SHOTS[shot].recovery;
      if (stroke.dive) land(p, stroke, w.time);
      else if (stroke.lift === 0 && distXZ(at, p.pos) > LUNGE_FROM) p.lockedUntil = w.time + LUNGE_LOCK;
      events.push({ type: "hit", side, shot, grade: judged.grade, speed: Math.hypot(s.vel.x, s.vel.y, s.vel.z), at });
      return;
    }
  }
  stroke.grade = "miss";
  if (stroke.dive) land(p, stroke, w.time);
  events.push({ type: "miss", side });
}

function settlePoint(w: World, events: WorldEvent[]): void {
  const at = { ...w.shuttle.pos };
  const hitter = w.lastHitter ?? w.score.server;
  const targetEnd = -courtEnd(w, hitter) as End;
  const isServe = w.rallyHits === 1;
  const inCourt = isServe
    ? inServiceCourt(at.x, at.z, targetEnd, serviceCourt(w.score))
    : inSinglesCourt(at.x, at.z, targetEnd);
  const to = inCourt ? hitter : other(hitter);
  const reason: PointReason = inCourt ? "in" : w.shuttle.touchedNet ? "net" : isServe ? "serviceFault" : "out";
  events.push({ type: "landed", at, inCourt });
  // A swing still on its way when the shuttle comes down has hit nothing.
  for (const side of SIDES) {
    const stroke = w.players[side].stroke;
    if (stroke && !stroke.resolved) {
      stroke.resolved = true;
      stroke.grade = "miss";
      if (stroke.dive) land(w.players[side], stroke, w.time);
      events.push({ type: "miss", side });
    }
  }
  const res = awardPoint(w.score, to);
  w.score = res.score;
  events.push({ type: "point", to, reason });
  if (res.gameOver) events.push({ type: "gameOver", winner: to });
  if (res.matchOver) events.push({ type: "matchOver", winner: to });
  w.phase = "point";
  w.phaseSince = w.time;
  w.phaseUntil = w.time + POINT_PAUSE;
}

/** Advances the match by one fixed step. The only way in is the two players' inputs. */
export function stepWorld(w: World, inputs: Record<Side, PlayerInput>, dt: number = DT): WorldEvent[] {
  const events: WorldEvent[] = [];
  if (w.phase === "over") return events;
  w.time += dt;

  if (w.phase === "point") {
    for (const side of SIDES) {
      const p = w.players[side];
      if (p.stroke && w.time >= p.stroke.endsAt) p.stroke = null;
      stepPlayer(p, NO_INPUT, courtEnd(w, side), w.time, dt, false);
    }
    if (w.time >= w.phaseUntil) {
      if (w.score.winner) {
        w.phase = "over";
        w.phaseSince = w.time;
      } else setUpServe(w);
    }
    return events;
  }

  // The shuttle moves first, so that when a racket comes through, `shuttle.pos` and `shuttleAt(w, w.time)` are the
  // same point. Strokes are judged against where the shuttle is now, not where it was a step ago.
  if (w.phase === "rally") {
    const result = stepShuttle(w.shuttle, dt);
    if (result === "net") {
      events.push({ type: "net" });
      w.flight = predictFlight(w.shuttle.pos, w.shuttle.vel);
      w.flightStart = w.time;
    }
    if (w.shuttle.state === "down") settlePoint(w, events);
  }

  const live = w.phase === "serve" || w.phase === "rally";
  const serving = w.phase === "serve";
  for (const side of SIDES) {
    const p = w.players[side];
    const input = live ? inputs[side] : NO_INPUT;
    const end = courtEnd(w, side);
    stepPlayer(p, input, end, w.time, dt, serving);

    if (p.stroke && w.time >= p.stroke.endsAt) p.stroke = null;
    if (!live) continue;
    const mayStart = !p.stroke && (!serving || side === w.score.server);
    if (input.action && mayStart) startStroke(w, side, input.action, input, events);

    const stroke = p.stroke;
    if (stroke && !stroke.resolved) {
      stroke.aim.right = input.right;
      stroke.aim.forward = input.forward;
      // Time is a running sum of steps; without the allowance a stroke could come through a step late.
      if (w.time >= stroke.hitAt - 1e-9) resolveStroke(w, side, events);
    }
  }
  return events;
}
