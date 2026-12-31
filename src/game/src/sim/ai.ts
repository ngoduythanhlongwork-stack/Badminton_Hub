import { PATH_DT } from "./ballistics";
import { familyFor, idealPoint, JUMP } from "./contact";
import { COURT, other, type End, type ServiceCourt, type Side } from "./court";
import { MOVE, NO_INPUT, type Action, type Family, type PlayerInput } from "./player";
import { gauss, makeRng, type Rng } from "./rng";
import { serviceCourt } from "./rules";
import { courtEnd, pressWouldDive, WINDUP, windupFor, type World } from "./world";
import type { Vec3 } from "./vec";

export type Difficulty = "easy" | "normal";

export interface AiParams {
  /** Seconds before it reads a shot the opponent has just struck. */
  reaction: number;
  /** How far off its first guess of the landing point can be, in metres. */
  readError: number;
  /** Standard deviation of its swing timing, in seconds. */
  timingError: number;
  /** Chance of aiming nowhere in particular. */
  aimError: number;
  /** Chance of picking a shot at random. */
  blunder: number;
  /** Share of its top speed it actually uses. */
  hustle: number;
  /** Chance that it throws itself at a low shuttle it can reach no other way. */
  dive: number;
}

export const AI: Record<Difficulty, AiParams> = {
  // Easy is beaten by its choices, not by its racket: it aims anywhere and picks odd shots as before, but it now gets
  // to most shuttles and meets them. With the old figures it missed more than one swing in four and lost 11–0.
  easy: { reaction: 0.35, readError: 0.38, timingError: 0.052, aimError: 0.5, blunder: 0.22, hustle: 0.86, dive: 0.45 },
  normal: { reaction: 0.27, readError: 0.25, timingError: 0.04, aimError: 0.2, blunder: 0.08, hustle: 0.95, dive: 0.9 },
};

export interface AiController {
  side: Side;
  update: (w: World) => PlayerInput;
}

interface Plan {
  contactAt: number;
  stand: Vec3;
  family: Family;
}

const ACTIONS: Action[] = ["clear", "drop", "smash", "drive"];
/** Where it waits between shots: on the centre line, this far from the net. */
const BASE_DEPTH = 3.6;
const REPLAN_EVERY = 0.15;
/** The highest it plans to meet the shuttle with its feet on the floor. */
const STANDING_TOP = 2.5;

/**
 * An opponent that plays through the same inputs as a person. It sees the world as it is, but only
 * reads a new shot after a reaction delay, misjudges where it will land, and mistimes its swing.
 */
export function createAi(side: Side, difficulty: Difficulty, seed: number): AiController {
  const params = AI[difficulty];
  const rng: Rng = makeRng(seed);

  let seenFlight = -1;
  let reactAt = 0;
  let readOffset = { x: 0, z: 0 };
  let timingNoise = 0;
  let plan: Plan | null = null;
  let nextPlanAt = 0;
  let choice: { action: Action; right: number; forward: number } | null = null;
  let pressed = false;
  let leave = false;
  let serveAt = -1;
  let serveAim = 0;
  let seenPhaseSince = -1;

  const moveTo = (w: World, end: End, target: { x: number; z: number }): PlayerInput => {
    const me = w.players[side].pos;
    const right = (target.x - me.x) * end;
    const forward = -(target.z - me.z) * end;
    const d = Math.hypot(right, forward);
    if (d < 0.05) return NO_INPUT;
    const k = (d < 0.3 ? d / 0.3 : 1) * params.hustle;
    return { right: (right / d) * k, forward: (forward / d) * k, action: null };
  };

  const choose = (w: World, end: End, family: Family, contact: Vec3): { action: Action; right: number; forward: number } => {
    const opp = w.players[other(side)].pos;
    const oppDepth = Math.abs(opp.z);
    const myDepth = Math.abs(contact.z);
    const r = rng();
    let action: Action;
    let forward = 0;
    if (family === "overhead") {
      if (myDepth <= 5.4 && r < 0.5) action = "smash";
      else if (oppDepth > 4.3) action = r < 0.75 ? "drop" : "clear";
      else if (oppDepth < 3.0) {
        action = "clear";
        forward = 1;
      } else action = r < 0.5 ? "clear" : r < 0.8 ? "drop" : "smash";
    } else if (family === "side") {
      action = r < 0.6 ? "drive" : r < 0.8 ? "drop" : "clear";
    } else if (myDepth < 2.3) {
      action = oppDepth < 3.0 ? (r < 0.8 ? "clear" : "drop") : r < 0.5 ? "drop" : "clear";
      if (action === "drop") forward = -1;
    } else {
      action = r < 0.85 ? "clear" : "drive";
    }
    // Aim away from where the opponent stands. `right` is in this player's own frame.
    let right: number;
    if (Math.abs(opp.x) < 0.4) right = rng() < 0.5 ? 1 : -1;
    else right = -Math.sign(opp.x) * end;
    if (rng() < params.aimError) right = [-1, 0, 1][Math.floor(rng() * 3)]!;
    if (rng() < params.blunder) {
      action = ACTIONS[Math.floor(rng() * ACTIONS.length)]!;
      forward = 0;
    }
    return { action, right, forward };
  };

  /**
   * The earliest point on the incoming flight that it can get to, which is also the highest. Once it has made up
   * its mind to smash it looks higher, for a point it can jump to.
   */
  const makePlan = (w: World, end: End, top: number): Plan | null => {
    const flight = w.flight;
    if (!flight) return null;
    const me = w.players[side].pos;
    const remaining = Math.max(0, flight.time - (w.time - w.flightStart));
    // The read gets better as the shuttle gets closer.
    const blur = Math.min(1, remaining / 1.5);
    const ox = readOffset.x * blur;
    const oz = readOffset.z * blur;

    const landing = flight.landing;
    // A serve has to land in the service court; anything after it, anywhere in the singles court.
    const lx = landing.x + ox;
    const lz = landing.z + oz;
    // Only a shuttle that looks clearly out is left alone; a close one is played.
    const out = w.rallyHits === 1 ? serveOutBy(lx, lz, end, serviceCourt(w.score)) : outBy(lx, lz, end);
    leave = out > 0.25;
    if (leave) return null;

    const first = Math.max(0, Math.ceil((w.time - w.flightStart) / PATH_DT));
    let fallback: Plan | null = null;
    for (let i = first; i < flight.path.length; i += 1) {
      const p = flight.path[i]!;
      if (p.z * end < 0.25 || p.y > top || p.y < 0.15) continue;
      const at = w.flightStart + i * PATH_DT;
      const seen = { x: p.x + ox, y: p.y, z: p.z + oz };
      const family = familyFor(seen.y);
      // Take it on whichever wing needs fewer steps.
      const fore = idealPoint({ x: 0, y: 0, z: 0 }, end, family, "fore");
      const back = idealPoint({ x: 0, y: 0, z: 0 }, end, family, "back");
      const standFore = { x: seen.x - fore.x, y: 0, z: seen.z - fore.z };
      const standBack = { x: seen.x - back.x, y: 0, z: seen.z - back.z };
      const dFore = Math.hypot(standFore.x - me.x, standFore.z - me.z);
      const dBack = Math.hypot(standBack.x - me.x, standBack.z - me.z);
      const stand = dFore <= dBack + 0.3 ? standFore : standBack;
      const d = Math.min(dFore, dBack + 0.3);
      const candidate: Plan = { contactAt: at, stand, family };
      fallback = candidate;
      const timeLeft = at - w.time - 0.08;
      if (d <= MOVE.maxSpeed * params.hustle * timeLeft + 0.35) return candidate;
    }
    return fallback;
  };

  return {
    side,
    update(w) {
      const end = courtEnd(w, side);
      const base = { x: 0, z: end * BASE_DEPTH };

      if (w.phase === "serve") {
        if (w.score.server !== side) return NO_INPUT;
        // The direction is read when the racket comes through, so it has to be held through the wind-up.
        if (w.players[side].stroke) return { right: serveAim, forward: 0, action: null };
        if (seenPhaseSince !== w.phaseSince) {
          seenPhaseSince = w.phaseSince;
          serveAt = w.time + 0.7 + rng() * 0.4;
        }
        if (w.time < serveAt) return NO_INPUT;
        serveAim = [-1, 0, 1][Math.floor(rng() * 3)]!;
        return { right: serveAim, forward: 0, action: rng() < 0.7 ? "clear" : "drop" };
      }
      if (w.phase !== "rally") return NO_INPUT;
      if (w.lastHitter === side) return moveTo(w, end, base);

      if (w.flightStart !== seenFlight) {
        // The opponent has just struck it (or it has come off the net). Nothing about this flight is
        // known until the reaction time is up.
        seenFlight = w.flightStart;
        reactAt = w.time + params.reaction * (0.85 + 0.3 * rng());
        readOffset = { x: gauss(rng) * params.readError, z: gauss(rng) * params.readError };
        timingNoise = gauss(rng) * params.timingError;
        plan = null;
        choice = null;
        pressed = false;
        leave = false;
        nextPlanAt = 0;
      }
      if (w.time < reactAt) return moveTo(w, end, base);

      if (w.time >= nextPlanAt) {
        plan = makePlan(w, end, choice?.action === "smash" ? STANDING_TOP + JUMP.lift : STANDING_TOP);
        nextPlanAt = w.time + REPLAN_EVERY;
        if (plan && !choice) choice = choose(w, end, plan.family, { x: plan.stand.x, y: 0, z: plan.stand.z });
      }
      if (!plan || !choice) return moveTo(w, end, leave ? w.players[side].pos : base);

      const input = moveTo(w, end, plan.stand);
      const pressAt = plan.contactAt - windupFor(WINDUP[choice.action]) + timingNoise;
      if (!pressed && w.time >= pressAt && !w.players[side].stroke) {
        pressed = true;
        // Not everybody goes to the floor for every shuttle: sometimes it is let go.
        if (pressWouldDive(w, side, choice.action) && rng() >= params.dive) return input;
        return { right: choice.right, forward: choice.forward, action: choice.action };
      }
      // Once the swing has started, hold the aim: the direction is read at contact.
      if (pressed && w.players[side].stroke && !w.players[side].stroke!.resolved) {
        return { right: choice.right, forward: choice.forward, action: null };
      }
      return input;
    },
  };
}

/** How far outside the receiver's service court a serve is; 0 when it is in. */
function serveOutBy(x: number, z: number, end: End, court: ServiceCourt): number {
  const across = x * end * (court === "right" ? 1 : -1);
  return Math.max(outBy(x, z, end), COURT.shortService - z * end, -across);
}

/** How far outside the singles court a point on this end is; 0 when it is in. */
function outBy(x: number, z: number, end: End): number {
  const depth = z * end;
  return Math.max(0, Math.abs(x) - COURT.singlesHalfWidth, depth - COURT.halfLength, -depth);
}
